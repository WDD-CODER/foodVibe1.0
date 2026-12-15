# Plan 872 — Live updates: a change anyone in a business makes shows at once for everyone in it

Status: draft
Depends-on: 871
Snapshot: 77f53ee2

## Problem Statement
Each person's app loads a business's data once and refreshes it only when that person reloads or acts. When the owner changes a price, a cook adds a product, a request arrives, or the owner removes someone, the other people of the business keep seeing the old picture until they reload, and a removed person keeps working (plan 871 cuts that to 30 seconds with a timer; this plan makes it instant). The Human asked on 2026-12-04 for "all the changes a business makes to go instantly to all its users", as a separate plan for later because it is a big job.

This plan adds one live channel per signed-in tab, from the server to the app, over Server-Sent Events (SSE: one long HTTP response the server writes small messages into). SSE fits better than WebSockets here: the traffic goes one way (server → app; the app keeps writing through the normal API), it runs over plain HTTP through Render and the Cloudflare tunnel, the browser reconnects by itself, and no package is needed. After every write the server sends a short notice to the people of that business ("products changed: id X"); each app reloads just what changed. Messages carry ids and types only, never the data, so the existing permission checks of the normal reads still decide what each person sees (a cook never receives a price through the channel).

## Goals & Success Criteria
**Primary:** with two people of one business signed in, a change made by one shows for the other within about 2 seconds, with no reload; a removed person is sent to sign-in at once.

- [auto] `pnpm run test:server` → exit 0, including the new `server/test/live.test.js`: `POST /api/v1/live/ticket` gives a one-use ticket valid for 30 seconds; `GET /api/v1/live?ticket=` opens a `text/event-stream` and refuses a used, expired or forged ticket with 401; a write through the generic API (create, update, delete, restore) sends `{ type: 'changed', entity, ids }` to every open stream of that business and to none of another business; a write by a person also reaches that person's other tabs but the notice is marked `self` for the tab that made it (by a tab id header) so it does not reload twice; removing a staff member or `logout-all` sends `{ type: 'session-ended', reason }` to that user's streams and closes them; a stream of a removed person is closed; a heartbeat comment goes out every 25 seconds; at most 5 open streams per user and 200 per business (the oldest closes); no message holds a field value — only entity type, ids and the kind of change.
- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/services/live.service.spec.ts` (connects after sign-in, gets a new ticket on every reconnect, backs off 1 s → 30 s on failure, closes on sign-out, pauses while the tab is hidden for more than 5 minutes and reconnects when visible, routes `changed` to the matching data service's reload, routes `session-ended` to the sign-out with plan 870's reason, ignores `self` notices) and the updated `src/app/core/services/base-entity-data.service.spec.ts` (a notice reloads only the listed ids, several notices within 300 ms become one reload, a notice for an entity the user cannot read does nothing).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — two people, one business: owner on one browser, a staff member on another, both on the inventory list; the owner adds a product → it appears on the staff member's list within about 2 seconds without a reload; the owner changes its name → the name changes there too.
- [human] Card — removed at once: the owner removes the staff member → the staff browser is at sign-in at once, with the removed-from-the-business message.
- [human] Card — a request arrives: with the requests page open, send a request from the public request form → it appears on the page without a reload.
- [human] Card — a weak connection: turn the Wi-Fi off for a minute and back on → the app reconnects by itself and shows what changed meanwhile.

## Execution Mode
- Parallel: no with plans that change `server/routes/generic.js` or `base-entity-data.service.ts`; yes with the rest.
- Concurrent plans: none planned; this plan runs on its own after the pilot waves.
- Isolated DB: no — no collection or document shape change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/live-bus.js
server/routes/live.js
server/app.js
server/routes/generic.js
server/routes/requests.js
server/routes/stock.js
server/routes/business.js
server/routes/auth.js
server/services/sessions.js
server/test/live.test.js
server/breadcrumbs.md
src/app/core/services/live.service.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/base-entity-data.service.ts
src/app/core/services/base-entity-data.service.spec.ts
src/app/core/services/request-data.service.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/interceptors/auth.interceptor.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/brain/decisions/
docs/workflow-kit/manifest.json
src/app/core/services/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

Filled from `node scripts/scope-check.mjs --arch --plan=<this file>`; each line below is one invariant the scope reaches.

- INV-1: preserves — notices carry entity types and ids only; every value still comes through the normal reads, so money fields stay hidden from staff exactly as today.
- INV-2: preserves — a notice goes only to streams of the business that wrote (the business comes from the token of the stream and of the write).
- INV-3: preserves — the server still owns every cross-document write; a notice is sent only after the write and its follow-ups are done, and the app only re-reads.
- INV-7: preserves — the requests router only adds a publish call after its existing writes; table and booking decisions are not touched.

## Reuse Check

- `live-bus.js` (in-process list of open streams per business and user; `publish(businessId, notice)`, `endUser(userId, reason)`) — family: server-auth — rung: 4 — why: no existing piece pushes from the server; the project has only request–response routes. One small module, no package.
- `live.js` (ticket route and the SSE route) — family: server-auth — rung: 3 — why: same shape as the other routers (`verifyToken`, limiter, counts-only logs).
- `LiveService` (opens and keeps the stream, routes notices) — family: http — rung: 4 — why: no existing client piece listens to the server; it calls the existing data services' reload instead of fetching data itself.
- The reload on a notice — family: http — rung: 3 — why: added once in `BaseEntityDataService`, so every entity service that extends it gets it; no per-page code.

## Adopt Check
- none — why: SSE is built into browsers (`EventSource`) and Express can write the stream; no package is added.

## Defaults

- loading-and-error-states — applies — how: a lost channel never blocks a screen; the app keeps working on normal requests and reconnects in the background.
- unsaved-changes-on-leave — applies — how: a notice never overwrites a form the person is editing; the form keeps their draft and the list behind it reloads (a "changed by someone else" hint in a form is Out of Scope).
- loader-centered — exception — why: a reload after a notice is silent; no loader is shown.
- empty-state-on-list — exception — why: no new list.
- modal-centered — exception — why: no new popup.
- modal-scrollable — exception — why: no new popup.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a cook, I want a product the owner just added to show on my list without reloading.
- As an owner, I want a staff member I removed to be out at once.
- As anyone, I want a new request to appear on the requests page while I look at it.
- As anyone on a weak kitchen connection, I want the app to catch up by itself when the signal comes back.

## Functional Requirements

### Must Have (P0)
- [ ] `POST /api/v1/live/ticket` (behind `verifyToken`): a random one-use ticket, valid 30 seconds, kept in memory with the user id, business id and token `iat`. `GET /api/v1/live?ticket=…` checks and burns the ticket and opens the stream (`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`, compression off for this route). The access token is never put in a URL.
- [ ] Notices: `changed` `{ entity, ids, kind: 'create' | 'update' | 'delete' | 'restore', by: 'self' | 'other' }`, `session-ended` `{ reason: 'removed' | 'signed-out-everywhere' | 'password-changed' }`, and a heartbeat comment every 25 seconds. No field values, names or amounts.
- [ ] Publishing: the generic API's create, update, bulk, delete and restore routes publish after a successful write; so do the special routers that write business data seen by others (requests, stock counts, business team and settings). One helper call per route, after the response is decided.
- [ ] Sessions: `revokeAllSessions` (removal, sign out everywhere, owner's password reset of staff) also calls `endUser(userId, reason)`, which sends `session-ended` and closes that user's streams. Plan 871's 30-second check stays as the fallback when the channel is down.
- [ ] Limits: 5 streams per user (a 6th closes the oldest), 200 per business; streams close after 1 hour and the app reconnects with a new ticket; the ticket route has its own limiter.
- [ ] `LiveService` (app): starts after sign-in and business switch, stops on sign-out; reconnects with backoff 1, 2, 5, 10, 30 seconds; after a reconnect it asks every open list to reload once (to catch what it missed); sends a tab id header (`X-Tab-Id`) on every API request through the existing interceptor so the server can mark `self` notices.
- [ ] `BaseEntityDataService` gets `onRemoteChange(ids, kind)`: reloads the listed ids (or the list when ids are many), several notices within 300 ms become one reload; a service whose entity the user cannot read ignores the notice.
- [ ] An ADR records the choice (SSE over WebSockets, ids-only notices, in-process bus), saved under `docs/brain/decisions/`.

### Should Have (P1)
- [ ] The notifications bell reloads on a notice for its type.

### Nice to Have (P2)
- [ ] A small "someone else changed this" line in an open edit form.

## UI/UX Notes
- Nothing new to see except data changing by itself. No new texts except none; the session-ended reasons reuse plan 870's messages.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Build the server's live channel — the bus, the ticket and stream routes, limits, heartbeat, mounted in the app — `server/services/live-bus.js`, `server/routes/live.js`, `server/app.js`, `server/breadcrumbs.md`.
- [x] A2: Send a notice after every write the business's people share — one publish call in the generic routes and in the requests, stock and business routers — `server/routes/generic.js`, `server/routes/requests.js`, `server/routes/stock.js`, `server/routes/business.js`.
- [x] A3: Close a removed or signed-out person's channel at once — `endUser` from `revokeAllSessions` and the logout-all route — `server/services/sessions.js`, `server/routes/auth.js`.
- [x] A4: Prove the channel's rules with server tests — every case of the first Done-when item — `server/test/live.test.js`.
- [x] A5: Keep one live connection per tab in the app and route its notices — `LiveService`, the tab id header, start and stop with the session, the session-ended path — `src/app/core/services/live.service.ts`, `src/app/core/services/live.service.spec.ts`, `src/app/core/services/user.service.ts`, `src/app/core/services/user.service.spec.ts`, `src/app/core/interceptors/auth.interceptor.ts`.
- [x] A6: Make every data list reload what changed — `onRemoteChange` in the base data service, the requests service hooked the same way — `src/app/core/services/base-entity-data.service.ts`, `src/app/core/services/base-entity-data.service.spec.ts`, `src/app/core/services/request-data.service.ts`.
- [x] A7: Record the decision and the inventory line — ADR and one inventory line for `LiveService` — `docs/brain/decisions/`, `docs/brain/inventory.md`.

## Technical Considerations
- Dependencies: plan 871 (session cut-off, the 30-second fallback), plan 870 (signed-out reasons).
- Hosting: Render keeps long HTTP responses open; the 25-second heartbeat keeps proxies and the Cloudflare tunnel from closing idle streams. The free Render plan sleeps when idle; a sleeping server simply means no stream until it wakes, and the app reconnects.
- Scale: the bus is in one process. If a second server process is ever added, the bus needs a shared channel (Redis or MongoDB change streams); Out of Scope, recorded in the ADR.
- Memory: about one small object per open tab; capped by the limits above.
- Security surface: a new long-lived route. The ticket keeps the token out of URLs and logs; notices hold ids only; the business of a stream comes from the ticket, never from the query.
- Project checks: reuse check done; every written test file is in the scope block; no `.claude/` path in scope; no new package.

## Out of Scope
- Two people editing the same form at once (merge or lock).
- A shared bus for more than one server process.
- Live updates for the public pages (request form, menu links).
- Offline queueing of writes (plan 869 covers its own two screens).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness follow-up, asked by the Human on 2026-12-04 ("all the changes a business makes go instantly to all its users"), planned for after the pilot waves. Not scheduled in a run yet; the Human starts it.
- behaviour: notices carry ids, never data, so permissions stay in the normal reads.
- behaviour: the tab that made a change does not reload on its own notice.
- evidence: `server/test/live.test.js` + session-cutoff + business-team → vitest exit 0, 38 pass; `ng test` of live/base-entity-data/user specs → 51 SUCCESS; `pnpm run build` exit 0; `pnpm run lint` exit 0 (0 errors).
- decision: a notice with ids fetches each id (`storage.get`, up to 20); more ids or none reload the list; a list not loaded or failed to load (cannot read) ignores notices.
- decision: the public request form (public.js, not in scope) publishes through `publishPublicWrites` mounted in `server/app.js` (business found from the slug).
- decision: `session-ended` in the app calls `refreshToken()`; the revoked refresh cookie answers 401 and the interceptor's existing path signs out with plan 870's reason.
- behaviour: business settings and team writes publish entity `business` / `team` (no app list listens yet) — reverse: drop the router.use in business.js.
- seen: scope gap — `docs/workflow-kit/manifest.json` needs an entry for the new ADR 0037 (kit-manifest-check: unclassified) and `src/app/core/services/breadcrumbs.md` needs a `live.service.ts` row (breadcrumbs-check). Both outside the scope block; A7 left open until approved.
- scope extended (approved 872-1): docs/workflow-kit/manifest.json (ADR 0037 entry), src/app/core/services/breadcrumbs.md (live.service.ts row); A7 done.
