# Plan 1048 — A change to an event shows in every open window without a reload

Status: done
Track: fix
Depends-on: none
Caused-by: 872
Snapshot: b20b168eb76a1349d184e7e0d7a6c0e68f828069

## Problem Statement

When someone moves an event to another stage, only the window that made the move shows the new stage. The same event in
another window, or on a team member's screen, keeps the old stage until that person reloads. The Human met it on
2026-12-31 while checking plan 1027: the assistant said the event moved, and the open events list still showed it under
"quote sent".

Plan 872 built the live channel: after a write the server sends "this entity, these ids changed" to every open window of
the business, and each window reads the item again. Four routers use it (`business`, `generic`, `requests`, `stock`).
`server/routes/events.js`, the only door for stage moves, notes, closing, logistics, loading, returns, shopping and
dietary needs, never got it. `server/routes/event-quotes.js` has the same gap: the first send of a quote moves an
inquiry to "quote sent" without a notice.

## Goals & Success Criteria

**Primary:** after any saved change to an event, every other open window of the same business shows it within a few
seconds, without a reload.

- [x] [auto] `pnpm --dir server exec vitest run test/live.test.js` passes. New cases, each failing on the old code: a stage move by the owner reaches a second member's stream as exactly `{ type: 'changed', entity: 'menuEvents', ids: [<event id>], kind: 'update', by: 'other' }`; the tab that made the move gets `by: 'self'`; another business gets nothing; adding a note and deleting a note each send one notice that carries no note text; a refused move (403) sends nothing.
- [x] [auto] `pnpm --dir server exec vitest run test/event-quotes.test.js` passes. New cases, spying on `publish` of `server/services/live-bus.js`: the first send of a quote for an inquiry publishes `menuEvents` with the event's id; a send for an event in a later stage publishes nothing.
- [x] [auto] `pnpm run test:server` → exit 0; `pnpm run test:ci` → exit 0; `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [ui] `e2e/ui/1048-1.spec.ts`: page `/menu-library` in two signed-in windows · the first window's API moves a throwaway event from "inquiry" to "quote sent" · the second window's row of that event shows the "quote sent" label within 10 seconds, with no reload.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/events.js
server/routes/event-quotes.js
server/test/live.test.js
server/test/event-quotes.test.js
src/app/core/services/operator-chat.service.ts
e2e/ui/1048-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — a notice carries the entity name and the event id only, and goes only to streams of the writer's own business. Each window then reads the event through the normal read, so a staff member still gets no event in a hidden stage (the read answers 404 and the row leaves the list) and no money field. No permission check changes.

## Reuse Check

- none — no new piece: both routers use the existing `publishAfterWrite` / `publish` of `server/services/live-bus.js`

## Adopt Check

- none — why: no new capability and no package change

## Defaults

- unsaved-changes-on-leave — exception — why: no form is added or changed; an open event form keeps its own draft, the notice refreshes only the stored copy
- empty-state-on-list — exception — why: no list is added or changed
- loading-and-error-states — exception — why: no screen or data request is added; the quiet re-read of plan 872 is used as it is
- app-list-container — exception — why: no list is added
- one-breakpoint-set — exception — why: no stylesheet changes
- row-action-icons — exception — why: no row action is added or changed
- loader-centered — exception — why: no loader is added or changed
- confirm-destructive-action — exception — why: no delete is added; deleting a note keeps its own behaviour, only its notice is new
- deleted-product-keeps-recipe-row — exception — why: no product or recipe is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want an event my team moved to show its new stage on my screen so that I never act on an old stage.

## Functional Requirements

### Must Have (P0)
- [x] Every successful write through `/api/v1/events/:id/…` sends one `menuEvents` notice with that event's id.
- [x] The stage move made by the first send of a quote sends the same notice; a send that moves nothing sends none.
- [x] A refused or failed write sends nothing, and no notice carries a field value.

## UI/UX Notes
- Page recipe: none — no screen: only the server's notices change; the lists re-read through plan 872's code

## Mockups
- none — nothing is drawn differently

## Atomic Sub-tasks

- [x] A1: Tell every open window when an event changes, so nobody keeps looking at an old stage — import `publishAfterWrite` from `../services/live-bus` and, next to `router.use(dataWriteLimiter)`, add `router.use(publishAfterWrite(path => { const id = path.split('/').filter(Boolean)[0]; return id ? { entity: TYPE, ids: [id], kind: 'update' } : null }))`. The kind is always `update`: a deleted note is still an update of the event. Write the `server/test/live.test.js` cases first and see them fail (seed the event with `menuEventBody` / `stored` from `server/test/helpers/v2-docs.js`, as the events router tests do) — `server/routes/events.js`, `server/test/live.test.js`
- [x] A2: Send the same notice when a quote's first send moves the event to "quote sent" — in `moveToQuoteSent` keep the result of `findOneAndUpdate`; when it is not null call `liveBus.publish(req.user.businessId, { entity: 'menuEvents', ids: [event._id], kind: 'update' }, tab)`, with `tab` the `x-tab-id` header cut to 64 characters as in `publishAfterWrite`. Import the module as an object (`const liveBus = require('../services/live-bus')`) so the test can spy on it — `server/routes/event-quotes.js`, `server/test/event-quotes.test.js`
- [x] A3: Correct the assistant's note that says the server sends no notice for a stage move — the comment above `refreshEvents_` only: the assistant's writes carry no tab id, so this window now gets the notice too, and the direct call stays for when the live channel is down (both land in one 300 ms re-read). No behaviour change — `src/app/core/services/operator-chat.service.ts`
- [x] A4: Prove it with two open windows — two browser contexts signed in with `signInQa`, `createQaEvent` with `{ stage: 'inquiry' }` and a unique name, both on `/menu-library`; wait until the second window's live stream is open (`page.waitForResponse` on `/api/v1/live?ticket=`), move the stage with a `PUT /api/v1/events/:id/stage`, expect the stage chip in the second window's row, take a screenshot, delete the event with `deleteQaEvent` — `e2e/ui/1048-1.spec.ts`

## Technical Considerations
- Dependencies: `live-bus` (plan 872) on the server; `routeLiveChange` / `onRemoteChange` in the browser, both unchanged.
- Backend / API: no request or response changes.
- Auth and validation: unchanged; the notice is sent only after a 2xx answer to a signed-in member.
- Security surface: ids only, same business only (INV-1).
- Data / migration: none.
- Load: each loading, returns or shopping tick makes every other open window that holds the events list read one event; ticks within 300 ms join into one read.
- Same-stage calls and repeated ticks answer 200 without a write and still send a notice; it costs one harmless read.
- Edits in progress: the event form is filled once, when the page opens, so a notice does not touch unsaved work. The stage bar, notes, closing, logistics, loading and shopping parts read the stored copy and show the new state.

## Out of Scope
- Other routers that send no notice (bookings, purchase orders, receiving, prep sheets, waste and more).
- Warning a person who edits an event that someone else saved meanwhile.
- Any change to the live channel itself.

## Critical Questions
- none

## Execution Notes
- Snapshot checked 2026-12-31: `publishAfterWrite` is used by `business`, `generic`, `requests` and `stock` only.
- 2026-12-31, built in wt-3. The stage, note and quote cases failed on the old code (3 of 40) and pass now; the "refused move sends nothing" case passes on both, as it guards against a new fault. 52 tests of the live channel, the quotes and the events router pass; build exit 0, lint 0 errors, error log empty.
- `e2e/ui/1048-1.spec.ts` passed twice in slot 3: both open windows showed "הצעת מחיר נשלחה" with no page load.
- decision: seen: scripts/next-plan-number.mjs, scripts/plan-close.mjs — both read three-digit plan numbers only, so the next number comes out as 1000 and a plan from 1000 on is never closed by the script
- 2026-12-31, merged as #857 (375981fb), every GitHub check green. On the PC one test of `server/test/scheduler.test.js` failed once in the full run beside a build, then the file passed twice alone and passed on GitHub.
