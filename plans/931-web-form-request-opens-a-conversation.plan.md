# Plan 931 — A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-05 (findings F-020; the other C-05 findings are plan 954)

## Problem Statement

A client sends a request through the public form of a restaurant, private chef or caterer. The form has no box for her own
words, the request makes no conversation (`/inbox` says "עדיין אין שיחות"), and the owner's request card offers only
"עריכה לפני אישור / אישור / חסר מידע / דחייה": there is nowhere to let the assistant draft a reply and nowhere to send it.
Finding: `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-020.md` (Major; seen by the private chef, the restaurant RS-D05
and the caterer CT-D04). The finding's diary step: "open the new request and use the assistant to draft the reply ... Send it."

Cause found in the code: `POST /api/v1/public/:slug/requests` (`server/routes/public.js`) calls `createRequest` and nothing
else; `publicRequestSchema` (`shared/schemas/public/public-request.schema.ts`) has no free-text field; a conversation is made
only by `handleInbound` (`server/services/inbound.js`) for the channels `sim` and `whatsapp` (`CONVERSATION_CHANNELS`), and a
conversation needs a channel with a transport (`server/services/channels/index.js`) to send a reply. The only text the
guest can write is the dietary box, which the owner then sees under the raw key `fd_q_dietary` (that raw key is cause C-41,
not this plan).

Fix in one line: the form gets an optional box "ההודעה שלכם"; when the guest writes in it, the server opens one conversation
for that request on a new channel `web_form`, stores her words as its first message and lets the existing assistant turn
run; a reply the owner (or the assistant) sends on that conversation is shown on the guest's own status page
(`/book/:slug/r/:token`), which is the only place a web-form guest can be reached without a phone channel.

## Goals & Success Criteria

Goal: a client who writes her words in the public form gets a conversation in the owner's inbox, the assistant can draft the reply there, and the sent reply reaches the client's status page. Finding: [F-020](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-020.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/public-requests.test.js` and `server/test/inbound.test.js`) → all tests pass on the in-memory database: a form request with `message` "שלום, אשמח להצעה לאירוע של 8 אורחים ב-14/1/2027" answers 201 and leaves exactly one conversation with `channel: 'web_form'`, `requestId` = that request, the request's client, status `bot`, and one inbound `guest` message with that exact text; a form request without `message` leaves no conversation; a `message` of 1,001 characters answers 400; a second request of the same guest makes a second conversation (one per request, never joined by phone); `GET /api/v1/public/:slug/requests/:token` returns `replies: []` before an answer and `replies: [{ at, text }]` after the owner's reply is stored on that request's conversation, and never a reply of another request's conversation (even of the same phone); `handleInbound` with `clientId` and `requestId` writes no new client and stores the message on the request's conversation.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request.page.spec.ts` → passes with new cases: step 3 shows the box "ההודעה שלכם" (`pb_message`), its text is sent as `message` on submit, an empty box sends no `message`, and the box stops at 1,000 characters.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts` → passes with new cases: two replies in the status answer are shown in time order under "תשובת {name}" (`pb_replies_title`), and an answer with no replies shows no such block.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Signed-out page `/book/<slug>` of a page that is switched on · fill the form, type "שלום, אשמח להצעה לאירוע של 8 אורחים" in "ההודעה שלכם", send · "הבקשה נשלחה" shows; then the owner's `/inbox` lists a conversation of that guest with those words as its first message.
- [human] Owner's `/inbox`, that conversation · press the assistant's draft (or type "תודה, נחזור אליך היום") and send · the guest's status page `/book/<slug>/r/<token>`, reloaded, shows the block "תשובת <business name>" with that text.

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d04 (the stranger request and the owner's requests list, then the inbox), kept script rs-d05 (the guest table request and the inbox).

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/conversation.schema.ts
shared/schemas/public/public-request.schema.ts
server/services/channels/index.js
server/services/inbound.js
server/services/conversations.js
server/routes/public.js
server/test/public-requests.test.js
server/test/inbound.test.js
src/app/pages/public-request/public-request.page.ts
src/app/pages/public-request/public-request.page.html
src/app/pages/public-request/public-request.page.spec.ts
src/app/pages/public-request/public-request-status/public-request-status.page.ts
src/app/pages/public-request/public-request-status/public-request-status.page.html
src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts
src/app/pages/public-request/services/public-request.service.ts
server/test/assistant-engine-settings.test.js
server/test/assistant-runs-router.test.js
server/test/booking-buttons.test.js
server/test/conversations-router.test.js
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/frontdesk-suggested.test.js
server/test/frontdesk-tables.test.js
server/test/frontdesk-turn.test.js
server/test/helpers/conversation-fixtures.js
server/test/outbound.test.js
server/test/scheduler.test.js
server/test/sim-router.test.js
server/test/restaurant-schema.test.js
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the public door still writes only through `server/routes/public.js`, the business comes from the slug, the conversation and message are stamped `createdBy: 'server'` / the guest actor, and the guest reads back only what its own token names (the replies of that request's own conversation).
- INV-2: preserves — every query and write carries the server-resolved `businessId`; no data crosses a business.
- INV-4: preserves — the new `message` field and the new channel value are in the shared Zod schemas, and the server validates the stored conversation and message with `checkStoredDoc`.
- INV-6: preserves — no AI call is added; the existing assistant turn (`server/routes/ai.js` path) runs as it does for a WhatsApp message.
- INV-7: preserves — `public.js` table assignment and holds are untouched; the conversation is written after the request is created and never decides availability.

## Reuse Check

- none — the conversation, the message, the assistant turn and the inbox already exist (`handleInbound`, `findOrCreateConversation`, `sendOut`); the plan adds one channel value, one inline transport in `server/services/channels/index.js`, one optional field, and a textarea and a reply list on two existing pages.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the public form keeps no draft by design (the page says nothing is stored); this plan adds one more field to it
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: the status page already has its loading and failed states; the reply list is part of the same answer
- hints-in-tooltips — exception — why: this plan adds no hint
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change a list screen
- one-breakpoint-set — exception — why: this plan adds no breakpoint
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan adds no modal
- modal-scrollable — exception — why: this plan adds no modal
- disabled-explains-why — exception — why: the submit button keeps its existing reason; the new box is optional and never disables it
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI prompt is changed; the existing turn already gets the date
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a client of a restaurant or a chef, I want to write my own words in the request form so that the business knows what I mean.
- As an owner, I want a web-form request to open a conversation so that the assistant can draft my reply and I can send it.
- As a client, I want to read the reply on my request page so that I do not have to wait for a call.

## Functional Requirements

### Must Have (P0)
- [ ] The public form has an optional message box (up to 1,000 characters) on its last step; the request schema accepts `message`.
- [ ] A request with a message opens one conversation on the channel `web_form` for that request (never joined to another request by phone), with the guest's words as its first inbound message, and the existing assistant turn runs.
- [ ] The `web_form` transport marks a reply `delivered`; the guest's status answer carries the replies of that request's own conversation (`replies`), and the status page shows them.

### Should Have (P1)
- [ ] A request without a message makes no conversation (nothing changes for today's guests).

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one optional textarea on the last step of the public form and one block on the status page.
- New dictionary keys (append-only): `pb_message` "ההודעה שלכם", `pb_message_hint` "אפשר לכתוב כאן מה חשוב לכם — נחזור אליכם", `pb_replies_title` "תשובת {name}".
- Both pages are the guest's, signed-out, Hebrew RTL; logical CSS only, existing classes (`c-input`, `pb-card`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the request carry the guest's own words — add an optional `message` (1 to 1,000 characters) to the public request schema and the value `web_form` to the conversation channels — shared/schemas/public/public-request.schema.ts, shared/schemas/entities/conversation.schema.ts
- [x] A2: Give a web-form conversation a transport that replies can leave through — inline transport `web_form` in the channel table: `real: true`, `clientSource: 'public_form'`, `send` answers `{ providerMessageId: 'form:' + newId(), status: 'delivered' }` — server/services/channels/index.js
- [x] A3: Let a message belong to a known client and request instead of a phone — `handleInbound` takes optional `clientId` and `requestId` (when `clientId` is given, no client is looked up or created) and `findOrCreateConversation` stores `requestId` on the conversation it creates — server/services/inbound.js, server/services/conversations.js
- [x] A4: Open the conversation when a request arrives with words — in `POST /:slug/requests`, after the request is created (both the auto-confirm path and the plain path), call `handleInbound` with channel `web_form`, `waId` = `'f' + request id without dashes`, `clientId`, `requestId`, `text` = `message`, `providerMessageId` = `'form:' + request id`; never log the text; a failure here is logged and does not fail the request — server/routes/public.js
- [x] A5: Let the guest read the replies of her own request — `guestView` adds `replies: [{ at, text }]` (outbound, delivered, text messages of the conversation whose `requestId` is this request, oldest first, at most 20); no author, no id, no phone — server/routes/public.js
- [x] A6: Add the message box to the form and show the replies on the status page — textarea `pb-message` on step 3 (maxlength 1000, optional), sent as `message` only when not blank; the status page lists `replies` under `pb_replies_title`; the new keys in the dictionary — src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.html, src/app/pages/public-request/public-request-status/public-request-status.page.ts, src/app/pages/public-request/public-request-status/public-request-status.page.html, src/app/pages/public-request/services/public-request.service.ts, public/assets/data/dictionary.json
- [x] A7: Cover the finding with specs — the server and client cases of the first three Done-when items — server/test/public-requests.test.js, server/test/inbound.test.js, src/app/pages/public-request/public-request.page.spec.ts, src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts

## Technical Considerations
- Backend / API: one optional body field on an existing public route; one extra field `replies` on an existing public read; no new route, no new collection (conversations and messages exist).
- Auth and security surface: the public route keeps `publicLimiter` and `honeypot`; the guest text is stored as plain text and never rendered as HTML (Angular text binding); replies are read only through the request's own token and only from the conversation tagged with that request id, so another person's phone number gives no access to a thread.
- Validation: `message` is a trimmed string of 1 to 1,000 characters in the Zod schema; the stored message and conversation pass `checkStoredDoc`.
- Data / migration: none; the new channel value is only written by new requests, old conversations are untouched.
- Cost: the assistant answers a web-form message exactly as it answers a WhatsApp one (same level setting, same AI cap); a business whose assistant level is 0 gets the conversation with no draft and answers by hand.

## Out of Scope
- A guest writing further messages after the first one (a "write back" box on the status page) — a later plan.
- Showing the guest's words on the owner's request card under /requests (they are in the inbox).
- The raw key `fd_q_dietary` shown on the request card (readiness cause C-41, F-021).
- The simulator refusing a real client's phone without a message on screen (F-020's last bullet; the 409 is deliberate and plan 954 changes how a test guest and a real guest meet).
- The assistant's wording quality (greeting by name, allergy question).

## Critical Questions
- Q: How does a web-form guest receive the owner's reply, when she has no WhatsApp conversation? A: decided by Planner (recommended): on her own status page (`/book/:slug/r/:token`), which she already has as the "מעקב אחרי הבקשה" link; no email or SMS is added.
- Q: Join the web-form conversation to the guest's other conversations by phone? A: decided by Planner (recommended): no, one conversation per request, so a stranger who types someone else's phone number can never read that person's replies.
- Q: Is the message required? A: decided by Planner (recommended): no, optional; today's form keeps working for guests who write nothing.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-05, finding F-020.
- behaviour: the message box is optional and sits on the last step, above the consent box.
- behaviour: a request with no message makes no conversation.
- behaviour: one conversation per request (`waId` is derived from the request id), never joined by phone.
- behaviour: the guest sees only delivered text replies, oldest first, at most 20, with no sender name.
- behaviour: a failure to open the conversation never fails the request; it is logged as `public.request.conversation_failed`.
- size: 15 files (0 new, 15 changed) — larger than the usual 8 because a channel needs its schema, transport, inbound door, public route and both guest pages; one finding, one cause; the other C-05 findings are in plan 954.
- evidence: `vitest run test/public-requests.test.js` -> 24 pass; `test/inbound.test.js` -> 29 pass; restaurant-schema, conversations-router, outbound pass.
- evidence: `ng test --include public-request.page.spec.ts --include public-request-status.page.spec.ts` -> 32 SUCCESS.
- evidence: `pnpm run build` -> exit 0; kit-manifest-check, kit-checks, override/ledger/breadcrumbs checks ok.
- scope extended: none (server/test/restaurant-schema.test.js was already in scope; its channel list now includes web_form).
