# Plan 953 — A stranger or another business cannot probe record ids, plant a prep sheet, read the platform's AI use, or reach the dev guest sign-in

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-33 (findings F-051, F-048, F-049, F-050, F-153)

## Problem Statement

The separation check (13,222 calls between three real businesses and a stranger) found no leak of another business's data,
and five small ways to learn or plant something across the line. Findings, all under
`C:\Users\danwe\Documents\foodvibe-readiness\findings\`:
[F-048](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-048.md) a business can learn whether a guessed record id exists
in another business (409 "Entity already exists" against 201);
[F-049](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-049.md) a prep sheet can be saved for an event that is not the
caller's (junk rows in the caller's own list);
[F-050](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-050.md) anyone, signed in or not, can read today's platform AI
use and the model names;
[F-153](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-153.md) `POST /auth/guest`, which issues a platform-admin token,
is protected only by "the caller's address is this machine", not by "this is not production";
[F-051](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-051.md) the connector note that lists these gaps plus four
routes that have only a token.

Causes found in the code: `POST /api/v1/data/:type` (`server/routes/generic.js`) keeps a client-sent `_id` (its own comment
says so) and answers a duplicate-key error with 409 whichever business owns the existing record; `PUT
/api/v1/prep-sheets/event/:eventId` (`server/routes/prep-sheets.js`) creates a sheet for any well-formed event id without
reading the `menuEvents` collection; `GET /api/v1/ai/usage` (`server/routes/ai.js`) is mounted with `optionalToken`; the
guest route in `server/routes/auth.js` tests `req.ip` against loopback only (`trust proxy 1` is the only thing between a
forged `X-Forwarded-For` and an admin token).

Fix in one line: the server always makes the id of a new record; a prep sheet is saved only for an event of the caller's
own business (404 otherwise, like every other event route); the AI-use read needs a sign-in; the guest sign-in answers 404
in production; the four token-only routes are checked and their reasons written down.

## Goals & Success Criteria

Goal: a stranger, or the owner of another business, learns nothing about ids, events or platform use that they should not, and cannot reach the dev admin sign-in on the live server. Findings: [F-048](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-048.md), [F-049](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-049.md), [F-050](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-050.md), [F-153](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-153.md), [F-051](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-051.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/stranger-probes.test.js`, `server/test/generic.test.js`, `server/test/prep-sheets.test.js` and `server/test/ai-allowance.test.js`) → all tests pass on the in-memory database, with these cases:
  - F-048: the owner of business A posts a valid supplier to `POST /api/v1/data/suppliers` with `_id` set to the id of a supplier of business B: the answer is 201 with a new `_id` that is not B's id, B's supplier is unchanged and A now has one more supplier; the same post with an id nobody has also answers 201 with a server-made `_id` that is not the id sent; both answers have the same keys; a post with no `_id` answers as before; a post for a type that is not allowed still answers its usual error.
  - F-049: A's owner (events module) sends `PUT /api/v1/prep-sheets/event/<id of an event of business B>` and `PUT /api/v1/prep-sheets/event/made-up-id` with `{ eventName: 'x', eventDate: '2031-01-01', eventUpdatedAt: 1, lines: [] }`: both answer 404 `{"error":"Event not found"}` and no sheet is stored in any business; the same body for an event of A answers 201, and again 200; a sheet that already exists for an event of A can still be saved.
  - F-050: `GET /api/v1/ai/usage` with no token answers 401 `{"error":"No token provided"}`; with a member's token it answers 200 and still carries `mine` (allowance, used, remaining).
  - F-153: with `process.env.NODE_ENV` set to `production`, `POST /api/v1/auth/guest` from the loopback address answers 404 `{"error":"Not found"}` and no `dev-guest` user is written; with `NODE_ENV` `test` it still answers 200 as the two existing tests that sign in through it expect.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Settings, the card "שימוש החודש" (signed in as an owner) · open Settings · the card still shows "נוצלו N מתוך M קריאות AI" and the AI recipe window's usage line still shows its number.

Proved later by (Phase 3, run by the loop, not the builder): kept script separation.mjs (rows "POST with B id as _id (collision)" now 201 with a new id, "prep sheet save by event id" now blocked with 404, the anonymous table row `GET /ai/usage` now 401, and `POST /auth/guest` not offered when the server runs in production mode).

## Execution Mode
- Parallel: no.
- Concurrent plans: none. Plans 913, 917 and 918 also edit `server/routes/generic.js` (and 913 `server/test/generic.test.js`), 936 and 945 edit `server/routes/ai.js`, 948 and 952 edit `server/routes/auth.js`; each in a different place, no hard dependency.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/generic.js
server/routes/prep-sheets.js
server/routes/ai.js
server/routes/auth.js
server/test/stranger-probes.test.js
server/test/generic.test.js
server/test/prep-sheets.test.js
server/test/ai-allowance.test.js
server/test/ai-known-metadata.test.js
server/test/modules-registry.test.js
server/test/price-list-prompt.test.js
docs/workflow-kit/manifest.json
server/test/gemini-client.test.js
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every change in this plan narrows what another business or a stranger can learn or write: the id of a new record is made by the server, a prep sheet needs an event of the caller's own business (the same `scopeFilter(req)` every event route uses), the platform AI read needs a token, and the dev admin sign-in disappears in production. No read or write is widened, `server/utils/permissions.js` is not edited, and the business still comes only from the signed token.
- INV-2: preserves — the new `menuEvents` read in the prep-sheet route is scoped by the token's business; `generic.js` keeps `stampNew` and the business scope on every write.
- INV-3: preserves — the renames and cascading updates in the generic route are untouched; only the `_id` a new record gets changes, and the server still makes every id.
- INV-6: preserves — the AI model calls in `server/routes/ai.js` still go through that file only; only the middleware of the usage read changes (`verifyToken` instead of `optionalToken`).

## Reuse Check

- none — no new component, util, pipe, service or class: the plan edits four existing route files and adds one server test file.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: no list or empty state changes
- loading-and-error-states — exception — why: no screen is changed
- hints-in-tooltips — exception — why: no hint is added
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no button is changed
- house-keyboard-focus — exception — why: no control is changed
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want another business to learn nothing about my record ids so that my kitchen's data stays mine.
- As an owner, I want my prep-sheet list to hold only sheets of my own events so that nobody can fill it with junk.
- As the platform owner, I want how busy the platform is and which models it runs on to stay private.
- As the platform owner, I want no way to a platform-admin token on the live server except a real sign-in.

## Functional Requirements

### Must Have (P0)
- [ ] `POST /api/v1/data/:type` always assigns the new record's `_id` itself, so a taken id and a free id are answered alike.
- [ ] `PUT /api/v1/prep-sheets/event/:eventId` creates a sheet only when the event exists in the caller's own business; otherwise 404 `Event not found`.
- [ ] `GET /api/v1/ai/usage` needs a sign-in.
- [ ] `POST /api/v1/auth/guest` answers 404 whenever `NODE_ENV` is `production`, whatever the caller's address.

### Should Have (P1)
- [ ] The four routes F-051 lists as token-only are checked; for each the reason it needs no module or role gate is written in the plan's notes.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen changes (the AI usage reads happen only on signed-in screens: the AI windows and Settings).
- No new dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the server the only maker of new record ids — in `POST /:type` drop `_id` from the body together with the other client-owned fields and always use `makeId()`; remove the comment that says a client id is honored; keep the 409 for the other unique indexes — server/routes/generic.js
- [x] A2: Save a prep sheet only for the caller's own events — before the create path of `PUT /event/:eventId` read `menuEvents` with `{ _id: eventId, ...scopeFilter(req), ...LIVE }` (projection `_id`) and answer 404 `{ error: 'Event not found' }` when there is none; an existing sheet is updated as before — server/routes/prep-sheets.js
- [x] A3: Put the platform AI-use read behind sign-in — mount `GET /usage` with `verifyToken` instead of `optionalToken` and update the header comment — server/routes/ai.js
- [x] A4: Take the dev guest sign-in out of production — first line of the handler: `if (process.env.NODE_ENV === 'production') return res.status(404).json({ error: 'Not found' })`, then the loopback check as today; update the comment — server/routes/auth.js
- [x] A5: Prove the four probes with the findings' own cases — cases of the first Done-when item in a new test file — server/test/stranger-probes.test.js
- [x] A6: Bring the old tests to the new rules — in `server/test/generic.test.js` the client-id cases now expect a server-made `_id` (the `_masterId` equals the returned `_id`, "restored-1" and "dup" are not kept, a repeated id gives a second record, 201); in `server/test/prep-sheets.test.js` seed a `menuEvents` row for every event id the tests save a sheet for (`e1`, `e-today`, `e-later`, `e-tomorrow-a`, `e-tomorrow-b`, `e-other` for business 2) and add the foreign-event case; in `server/test/ai-allowance.test.js` the "no token" case expects 401 — server/test/generic.test.js, server/test/prep-sheets.test.js, server/test/ai-allowance.test.js
- [x] A7: Check the four token-only routes and write down why each stays as it is — read each handler and confirm it filters by the caller's own business: `POST /ai/match-product-names` (any signed-in member, staff paste ingredients too; spends the business's AI allowance), `POST /ai/voice/transcribe` (spends the business's allowance, recording kept in the caller's own business), `GET /receiving/orders/:orderId` (reads only the caller's own business, money stripped for staff), `GET /stats/business` (own business; staff get the funnel only); write one line per route under Execution Notes, no code change — this plan file only

## Technical Considerations
- Security surface (one line): closes an id-existence oracle across businesses, a junk-write path, an anonymous read of platform AI use and the dev admin sign-in in production; widens nothing.
- Backend / API: `POST /data/:type` no longer honors a client `_id` (nothing in the app sends one: the client's `appendExisting` helper the old comment names no longer exists); a caller that sent an id now receives a different one in the answer and must use it. `GET /ai/usage` changes from 200 to 401 for a caller with no token; every caller in the app is signed in.
- Auth and security surface: this plan closes one oracle (record ids across businesses), one junk-write path, one anonymous read of platform data and one dev admin door; it adds no new input and widens nothing. `trust proxy 1` and the loopback test stay as a second guard in non-production.
- Validation: the prep-sheet body schema is unchanged; the event check comes first on the create path, after the id shape check.
- Data / migration: none; no stored data changes, and sheets already saved for foreign or made-up event ids (test data) stay as they are. Code-only fix, no hold.
- Other server tests that post an `_id` to the generic route and expect it back would fail; the builder runs the files named in the Done-when item, and if a test outside the scope fails it stops with `approved: <path>` for that file.

## Out of Scope
- Module or role gates on `POST /ai/match-product-names`, `POST /ai/voice/transcribe`, `GET /receiving/orders/:orderId` and `GET /stats/business`: checked and left as they are by decision (see Critical Questions); no leak was found by the separation check on any of them.
- Confirming on the live host that `POST /auth/guest` answers 404 behind the proxy: the check row belongs to the go-live list (deep check 15); this plan makes the route closed in production regardless of the proxy.
- A per-business or per-user view of AI use for the people who need it (it is on `GET /ai/usage` `mine` already).
- Cleaning junk prep sheets already stored for events that do not exist.

## Critical Questions
- Q: Ignore a client `_id` always, or only on a collision? A: decided by Planner (recommended): always; a caller that sees its own id back only when the id is free would still learn about taken ids.
- Q: Which modules or roles gate the four token-only routes? A: decided by Planner (recommended): none are added. `match-product-names` is deliberately open to any member (its header says staff paste ingredients too) and `ai_create` does not govern the other import routes; `voice/transcribe` is metered by the business allowance; the two reads are business-scoped and money-stripped; no leak was found; a gate would only break staff screens.
- Q: Hide the platform AI use from every signed-in member too? A: decided by Planner (recommended): no; signed-in members keep it (the AI windows show the remaining count), only the anonymous read goes.
- Q: Keep the guest route in development? A: decided by Planner (recommended): yes, only when `NODE_ENV` is not `production`; two tests use it.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-33, findings F-051, F-048, F-049, F-050, F-153.
- behaviour: the server ignores a client-sent `_id` on `POST /data/:type` in every case.
- behaviour: a prep sheet for an event of the caller's business is created as before; an event that is not in the caller's business answers 404 `Event not found`, the answer every other event route gives.
- behaviour: `GET /ai/usage` answers 401 without a token; the `mine` part is unchanged for signed-in callers.
- behaviour: `POST /auth/guest` answers 404 in production mode whatever the address.
- behaviour: no module or role gate is added to the four token-only routes of F-051 item 4 (reasons in the Critical Questions).
- behaviour: no hold: no stored data is changed.
- size: 8 files (1 new, 7 changed).
- A7 `POST /ai/match-product-names`: stays token-only; it reads no database (only the lists the caller sends) and the call is metered on the token's user and business (`usageOf(req)`).
- A7 `POST /ai/voice/transcribe`: stays token-only; metered the same way, and `putPrivateFile(req)` stores the recording under `req.user.businessId`.
- A7 `GET /receiving/orders/:orderId`: stays token-only; order and receipts are read with `scopeFilter(req)` and money is stripped without `editMoney`.
- A7 `GET /stats/business`: stays token-only; business from `req.user.businessId`, data under `scopeFilter(req)`, usage and open requests only for the owner level.
- evidence: `vitest run --no-file-parallelism` on 53 route test files → 991 passed, 2 failed, both in `server/test/gemini-client.test.js`; on 39 more files → 595 passed, 1 failed (`prep-sheets.test.js`, fixed, then 15/15); `pnpm run build` → ok.
- resolved (ask 953-1, `approved: server/test/gemini-client.test.js`): the two `GET /ai/usage` reads in that file now send the admin token.
- evidence (resume, after the run branch merge): `vitest run --no-file-parallelism` on the server test files that call the changed routes, two batches → `Test Files 124 passed (124), Tests 2015 passed` and `Test Files 45 passed (45), Tests 682 passed`, both exit 0; `pnpm run build` → exit 0; `scope-check --diff=origin/orch/readiness-fixes-4` → `SCOPE: ok`; `kit-checks` → `ok (8 checks)`; `kit-manifest-check` → ok; `log-query --since=plan-start --level=error` → exit 0 (no database configured).
