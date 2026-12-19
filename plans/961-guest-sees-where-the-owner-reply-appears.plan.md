# Plan 961 — The guest is told where the owner's reply will appear, the status page refreshes itself, and a guest who wrote nothing can still be answered

Status: draft
Track: fix
Depends-on: 960
Caused-by: 931
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (card ⑳)

## Problem Statement

Plan 931 made the owner's reply reach the guest, but only on the guest's own status page, and nothing tells the guest so. The Human's
card ⑳: "tester never found where the guest sees/types with the confirmation message." Diagnosis A, item 4:

- The reply reaches the guest only if the guest typed the message box on step 3 (`pb-message`): `openConversation` in
  `server/routes/public.js` (line 117) returns at once when `message` is empty, so no conversation exists and the owner has nothing to
  answer on.
- Nothing on the confirmation screen (`pb-done` in `src/app/pages/public-request/public-request.page.html`) says that the reply will
  appear on the tracking page, and the box itself ("ההודעה שלכם", placeholder "אפשר לכתוב כאן מה חשוב לכם — נחזור אליכם") does not
  say that the answer comes back there.
- The status page (`src/app/pages/public-request/public-request-status/public-request-status.page.ts`) reads the request once in its
  constructor; a guest who keeps it open never sees a reply that arrives later, and a guest with no reply yet sees nothing about replies.

## Goals & Success Criteria

Goal: a guest who sends the form knows, on the form and on the confirmation screen, that the business's answer will appear on the
tracking page; the tracking page shows a new reply without a manual reload; and the answer can reach every guest, also one who left the
message box empty.
The Human's words (card ⑳): "tester never found where the guest sees/types with the confirmation message." Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/public-requests.test.js`) → all tests pass on the in-memory database. Changed and new cases: a form request with no `message` answers 201 and leaves exactly one conversation (`channel: 'web_form'`, `requestId` of that request, the request's client, no new client) whose only message is the inbound guest line "הבקשה נשלחה בטופס, ללא הודעה"; a reply of the owner stored on that conversation (`direction: 'out'`, `status: 'delivered'`) comes back in `replies` of `GET /api/v1/public/<slug>/requests/<token>`; a request with a message still makes one conversation with the guest's exact words; a `message` of 1,001 characters is still 400.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts` passes. New cases (with the clock mocked): a request with no reply shows the line `[data-testid="pb-replies-waiting"]` (the key `pb_replies_waiting`); after 30 seconds the page asks again and, when the answer now holds a reply, shows it under `[data-testid="pb-replies"]` and drops the waiting line; the page asks again every 30 seconds while the status is waiting, qualified, needs info or approved; it stops asking when the status is declined, cancelled or expired and when the page is destroyed; a failed refresh keeps what is on the screen and shows no error.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request.page.spec.ts` passes. New cases: step 3 shows `[data-testid="pb-message-note"]` (key `pb_message_note`) under the label `pb_message_title`; each of the three confirmation screens (table confirmed, table waiting, any other kind) shows `[data-testid="pb-reply-hint"]` (key `pb_done_reply_hint`) next to the status link; an empty box still sends no `message` from the page (the server adds the line).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Public booking page `/book/<slug>` of a page that is switched on, step 3 · leave the message box empty, tick the consent and send · the confirmation screen reads "הבקשה נשלחה" (or "הבקשה התקבלה") and a line under it says the reply will appear on the tracking page ("מעקב אחרי הבקשה").
- [human] Owner's `/inbox` · open the conversation of that guest (its only line is "הבקשה נשלחה בטופס, ללא הודעה"), type "תודה, נחזור אליך היום" and send · the guest's tracking page, left open, shows "תשובת <business name>" with that text within about 30 seconds, without a reload.
- [human] The same tracking page before the owner answered · the page says that an answer will appear there ("כשתהיה תשובה היא תופיע כאן").

Re-checked by: the Human's card ⑳ (re-sent after the run).

## Execution Mode
- Parallel: no — shares `public-request.page.spec.ts` with plan 960; run after it.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change: the server opens a conversation per new request only; requests made before this plan keep having none.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/public.js
server/test/public-requests.test.js
src/app/pages/public-request/public-request.page.html
src/app/pages/public-request/public-request.page.spec.ts
src/app/pages/public-request/public-request-status/public-request-status.page.ts
src/app/pages/public-request/public-request-status/public-request-status.page.html
src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the conversation is made with the request's own `businessId` and `clientId`, as plan 931 does; nothing crosses businesses.
- INV-7: preserves — no table, hold or booking rule is touched; only the call that opens a conversation after the request is stored.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the new lines are `<p>` elements inside the existing `pb-card`, with the existing `pb-sub` class; the refresh is a timer inside the existing status page. uses: .pb-sub

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — exception — why: the refresh is silent on purpose (a failed refresh keeps the screen as it is, no loader flash, no error); the first load keeps its loader and its error state unchanged
- empty-state-on-list — exception — why: this plan does not change that behaviour (the waiting line is a note on a card, not a list)
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour (the form's box and consent are unchanged)
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour (the page's cancel buttons and their confirm are untouched)
- house-tooltip — exception — why: this plan adds no tooltip; the new lines are visible text
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- loader-centered — exception — why: this plan does not change that behaviour (the page keeps its loader for the first load; the refresh shows none)
- hints-in-tooltips — exception — why: the guest page is public and phone-first; the reply hint is plain visible text on the page, not a tooltip, so a guest cannot miss it
- activity-log-on-write — exception — why: the write is the guest's own public request that plan 931 already stores; this plan only changes the text of the first message and adds no new write path

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a guest, I want to be told on the confirmation screen where the business's answer will appear so that I know to come back to my tracking page.
- As a guest who keeps the tracking page open, I want a new reply to show up without my reloading.
- As a business owner, I want every web-form request to have a conversation so that I can answer a guest who wrote nothing.

## Functional Requirements

### Must Have (P0)
- [ ] `openConversation` in `server/routes/public.js` always opens the request's conversation: with the guest's words when she wrote them, otherwise with the fixed first line "הבקשה נשלחה בטופס, ללא הודעה" (author guest, as any inbound line; one conversation per request, no new client).
- [ ] The confirmation screen (all three variants) carries one visible line, `pb_done_reply_hint`, saying the reply appears on the tracking page and pointing at the link below it.
- [ ] The message box on step 3 has a clearer title (`pb_message_title`) and a visible note (`pb_message_note`) that the business's answer comes back on the tracking page; the existing placeholder key `pb_message_hint` is kept.
- [ ] The tracking page refreshes itself every 30 seconds while the request is waiting, qualified, needs info or approved, silently (no loader, no error on a failed refresh); it stops when the request is declined, cancelled or expired and when the page closes.
- [ ] The tracking page shows `pb_replies_waiting` while there is no reply and the request is not finished.

### Should Have (P1)
- [ ] The timer does not run while the browser tab is hidden (`document.visibilityState`), and the first tick after it becomes visible refreshes at once.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — a public guest page that already exists; two text lines and a silent refresh are added, no frame, header or list changes.
- New keys in `public/assets/data/dictionary.json` (append): `pb_message_title`: "כתבו לנו הודעה (לא חובה)"; `pb_message_note`: "התשובה שלנו תופיע בעמוד המעקב של הבקשה — תקבלו את הקישור אחרי השליחה"; `pb_done_reply_hint`: "כשנחזור אליכם, התשובה תופיע בעמוד המעקב — שמרו את הקישור או לחצו על «מעקב אחרי הבקשה»"; `pb_replies_waiting`: "כשתהיה תשובה היא תופיע כאן — העמוד מתעדכן מעצמו". The existing `pb_message` and `pb_message_hint` are not rewritten.
- RTL: the lines are plain `<p class="pb-sub">` text; no physical `left`/`right`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Open a conversation for every web-form request, also when the guest wrote nothing — in `openConversation` use the guest's text, or the fixed line "הבקשה נשלחה בטופס, ללא הודעה" when the box was empty; keep the `try/catch` that never fails the request; before changing, grep `server/test` for tests that post to `/requests` and count conversations and fix any this changes — `server/routes/public.js`
- [x] A2: Prove the owner's reply can reach a guest who wrote nothing — change the case "no message: no conversation" into "no message: one conversation with the fixed line", and add the case: owner reply stored on it appears in `replies`; keep the 1,000 / 1,001 character cases — `server/test/public-requests.test.js`
- [x] A3: Say on the form where the answer comes back — new label and visible note under the message box (data-testid `pb-message-note`), keep the placeholder; append the four dictionary keys — `src/app/pages/public-request/public-request.page.html`, `public/assets/data/dictionary.json`
- [x] A4: Say on the confirmation screen that the reply appears on the tracking page — one `<p class="pb-sub" data-testid="pb-reply-hint">` with `pb_done_reply_hint` in each of the three done variants, next to the status link — `src/app/pages/public-request/public-request.page.html`
- [x] A5: Make the tracking page refresh itself — a 30-second timer started outside the Angular zone (so `whenStable` in specs still settles) that re-enters the zone to call a silent refresh (`getStatus` then `apply` without setting the loading state, errors ignored), cleared in `DestroyRef.onDestroy`, skipped while the tab is hidden and while the status is declined, cancelled or expired — `src/app/pages/public-request/public-request-status/public-request-status.page.ts`
- [x] A6: Tell a waiting guest that the answer will appear — `[data-testid="pb-replies-waiting"]` line with `pb_replies_waiting` under the status block when there are no replies and the request is not finished — `src/app/pages/public-request/public-request-status/public-request-status.page.html`
- [x] A7: Cover the guest pages with specs — status page with the mocked clock (waiting line, refresh shows a new reply, repeats, stops on finished statuses and on destroy, failed refresh keeps the screen); form page (note under the box, hint on all three confirmation variants, empty box sends no `message`) — `src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts`, `src/app/pages/public-request/public-request.page.spec.ts`

## Technical Considerations
- Dependencies: `handleInbound` (`server/services/inbound.js`) already accepts `clientId` and `requestId` (plan 931) and runs the assistant's turn after storing the line; this plan does not change it. The fixed first line goes through the same path as a typed message, so the assistant may draft a reply to it as it does for any inbound line.
- The refresh uses the existing `PublicRequestService.getStatus` (the one call the page makes today); no new endpoint.
- New files needed: none.
- Model changes: none.
- Backend / API: no new route; `POST /api/v1/public/:slug/requests` now always opens the conversation (response shape unchanged).
- Auth and validation: none new; the status route is still keyed by the token only.
- Security surface: public route; the fixed line is a constant, no guest input reaches it; no phone, id or author is added to the status answer.
- Data / migration: none.
- Project checks: log-query item present; dictionary keys named; no folder gets a new file, so no `breadcrumbs.md` line. Server tests use the in-memory database.

## Out of Scope
- A box on the tracking page where the guest can write back (a second guest message after sending) — a new endpoint; not asked.
- Push, e-mail or SMS notice that a reply arrived.
- Opening conversations for requests made before this plan.
- The owner's inbox and the assistant's reply logic.

## Critical Questions
- Q: What happens when the guest left the message box empty? A: decided by Planner (recommended): the server still opens the conversation, with the fixed first line "הבקשה נשלחה בטופס, ללא הודעה", so the owner can always answer and the answer always shows on the tracking page. The alternative (no conversation) is what left the Human's tester with no reply.
- Q: Poll or a refresh button? A: decided by Planner (recommended): a silent 30-second poll — the guest does not have to know to press anything; no new button or key.
- Q: Which statuses keep polling? A: decided by Planner (recommended): waiting, qualified, needs info and approved (an approved request can still get a reply); declined, cancelled and expired stop it.

## Execution Notes
- behaviour: empty message → fixed first line "הבקשה נשלחה בטופס, ללא הודעה" stored as the guest's inbound message (one conversation per request).
- behaviour: refresh = silent poll every 30 seconds (no refresh button), paused while the tab is hidden, stopped on declined / cancelled / expired and on destroy.
- behaviour: the box title says "(לא חובה)"; the box stays optional.
- Overlap: plan 960 edits `public-request.page.ts` and `public-request.page.spec.ts`; this plan edits `public-request.page.html` and the same spec file, hence `Depends-on: 960`. Plans 931 and 934 are merged on the run branch.
- size: 7 files plus the dictionary hotspot.
- cause note: Caused-by 931 because that plan built the reply path without telling the guest where it appears and only for a guest who typed a message.
- evidence: focused server test files (vitest) -> all passed, public-requests.test.js 35/35.
- evidence: ng test, status page + form page specs -> exit 0, TOTAL 58 SUCCESS; the other focused specs -> TOTAL 403 SUCCESS.
- evidence: node --test scripts/test/style-708.test.mjs style-888.test.mjs -> pass 12, fail 0; pnpm run build -> output written.
- not run: e2e specs under e2e/ and e2e-qa/ (no running app in the builder folder); whole suites are the gate's.
