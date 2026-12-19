# Plan 952 — A stranger cannot lock an owner out, dodge the guest-form limit, read a customer's name, keep a copy of a signed-out session, or break the requests page

Status: draft
Track: fix
Depends-on: 931, 934, 948
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-32 (findings F-170, F-165, F-166, F-143, F-167, F-168, F-169)

## Problem Statement

The two doors a stranger can reach, the sign-in window and the public request form, have seven small holes. Findings, all
under `C:\Users\danwe\Documents\foodvibe-readiness\findings\`:
[F-170](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-170.md) anyone who knows an owner's login name can keep that
account locked (5 wrong passwords, 15 minutes, and the right password is refused too);
[F-165](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-165.md) the guest-request limit (20 per 15 minutes per address
and link name) can be dodged by typing the link name in capitals;
[F-166](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-166.md) typing a known customer's phone on the form shows that
customer's stored name on the guest's status page;
[F-143](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-143.md) "התנתקות" only clears the cookie, a copy keeps
signing in for 30 days;
[F-167](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-167.md) a 200-letter guest name with no spaces runs off the
owner's request card;
[F-168](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-168.md) the public booking page downloads the whole starter
catalog (1.2 MB);
[F-169](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-169.md) the form saves a past date or 5,000 guests against a
rule of 12, and a draft business's name can be read by guessing its link.

Causes found in the code: (1) `auth.js` `POST /login` stores `failedAttempts` and `lockedUntil` on the account, so the lock
follows the account, not the address that guessed; (2) `ipAndSlugKey` in `server/middleware/rate-limit.js` uses the slug as
typed while `loadPublicProfile` lower-cases it; (3) `createRequest` (`server/utils/request-create.js`) stores
`guestName: client.name`, the customer found by phone, and `guestView` returns it; (4) `POST /logout` only calls
`res.clearCookie`; refresh tokens carry no session id, so only `revokeAllSessions` can end one; (5) the request card shows
`guestName` in a flex child with no `min-inline-size` and no wrapping rule; (6) `BaseEntityDataService` and
`UnitRegistryService` start their catalog loads in their constructors, and the root component creates them on every page
including `/book/:slug`; (7) `POST /public/:slug/requests` checks the answers but not the date or the party size against the
profile rules, and `GET /public/:slug` answers `{ available: false, displayName }` for a draft profile.

Fix in one line: lock a sign-in by account and address together; count the link name in lower case; store the name the
guest typed; end the one session that signs out; wrap long names; keep the guest page from downloading the catalog; refuse a
past date or a party above the rule; answer a draft link as "not found"; and add one production-mode check of the per-address
limits.

## Goals & Success Criteria

Goal: the public form and the sign-in window can be probed or flooded by a stranger without locking an owner out, reading a customer's name, dodging the limit or leaving a live copy of a signed-out session. Findings: [F-170](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-170.md), [F-165](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-165.md), [F-166](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-166.md), [F-143](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-143.md), [F-167](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-167.md), [F-168](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-168.md), [F-169](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-169.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/login-lock-per-address.test.js`, `server/test/auth-logout-session.test.js`, `server/test/auth-messages.test.js`, `server/test/business-team.test.js`, `server/test/public-guard.test.js` and `server/test/public-requests.test.js`) → all tests pass on the in-memory database, with these cases:
  - F-170: five wrong passwords for `rdd9_owner` from address A answer 401, 401, 401, 401, 423 `ACCOUNT_LOCKED` with `retryAt` 15 minutes ahead and the right password from address A is then also 423; from address B (a different `X-Forwarded-For` behind `trust proxy`) the right password signs in (200) and four wrong ones answer 401 (no lock); an unknown name locks the same way from address A (423 on the fifth) and a known and an unknown name look alike; a reset-password by email and the owner's reset of a staff password clear the lock of that name for every address; a successful sign-in clears the pair's count.
  - F-165: `ipAndSlugKey({ ip, params: { slug: 'RDREP-3-CATERING' } })` equals `ipAndSlugKey({ ip, params: { slug: 'rdrep-3-catering' } })`; 20 requests to `/public/rdrep-3-catering/requests` followed by the 21st to `/public/RDREP-3-Catering/requests` answers 429 `{"error":"Too many requests"}`.
  - F-166: a request with `guestName` "אורח בדיקה D9 אחד" and phone 050-9990001, then a second with `guestName` "שם אחר לגמרי" and the same phone: `GET /public/<slug>/requests/<token of the second>` returns `guestName: 'שם אחר לגמרי'`; the one client of that phone keeps its first name; the client's counters show two requests.
  - F-143: a refresh cookie signed with session id `s1`, then `POST /api/v1/auth/logout` with that cookie answers 200 and `POST /api/v1/auth/refresh` with a copy of the same cookie answers 401 `SESSION_ENDED`; a second cookie of the same user with session id `s2` still refreshes (200); a cookie with no session id (signed before this plan) still refreshes; `POST /logout` with no cookie answers 200.
  - F-169: `wanted.date` `2020-01-01` answers 400 `BAD_REQUEST_INPUT` and writes no request or client; `partySize` 5000 against a profile rule `maxPartySize` 12 answers 400 and writes nothing; `partySize` 12 and a date of today in Israel are accepted (201); a catering request of 5000 guests is accepted when its kind has no `maxPartySize`; `GET /public/draft-one` answers 404 `{"error":"NOT_FOUND"}` exactly like an unknown link, `POST /public/draft-one/requests` answers 404 (not 403), and a suspended profile still answers `{ available: false, displayName }`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/requests/components/request-card/request-card.component.spec.ts` → passes with a new case: a request whose `guestName` is 200 letters with no spaces renders `.rq-name` with `overflow-wrap: anywhere` and its `scrollWidth` not larger than its card's `clientWidth`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/base-entity-data.service.spec.ts` → passes with new cases: with the location at `/book/rdrep-2-cafe` a service built with `autoLoad` makes no storage read until `ensureLoaded()` is called; at `/dashboard` it reads at once as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/unit-registry.service.spec.ts` → passes with new cases: at `/book/rdrep-2-cafe` the constructor starts no taxonomy load; at `/dashboard` it does.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Owner's `/requests` with a request whose guest name is 200 letters without spaces · open the page · the name wraps or is cut inside its own card and the card grid stays straight.
- [human] A signed-out window (no cookies) · open `/book/<slug of a live business>` · the form shows with the business name and a request can be sent to the end; the browser's network list shows no request to `/data/products`, `/data/suppliers` or `/data/taxonomyTerms`.

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers C-32; the D9 checks are re-run by command (the limits, the public form limit and the API submissions of deep check 9). New check row Q-D9-1 (run once before go-live, against a server started in production mode with a throwaway database, from one address): the 11th `POST /api/v1/auth/login` within 15 minutes → 429 `{"error":"RATE_LIMITED"}`; the 6th `POST /api/v1/auth/signup` within an hour → 429 `{"error":"RATE_LIMITED"}`; the 6th `POST /api/v1/auth/forgot-password` within an hour → 429 `{"error":"RATE_LIMITED"}`; the 11th `POST /api/v1/auth/reset-password` within 15 minutes → 429 `{"error":"RATE_LIMITED"}`; every one of those answers carries `RateLimit-Limit` and `RateLimit-Remaining` headers.

## Execution Mode
- Parallel: no.
- Concurrent plans: none. Depends-on 931 and 934: they change the same public route file (`server/routes/public.js`), the same test file (`server/test/public-requests.test.js`) and, for 934, the request card spec; Depends-on 948: it changes the user model, `server/routes/auth.js` and `server/routes/business.js` too. This plan merges after all three.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/middleware/rate-limit.js
server/services/login-throttle.js
server/services/sessions.js
server/services/password-reset.js
server/models/user.model.js
server/routes/auth.js
server/routes/business.js
server/routes/public.js
server/utils/request-create.js
server/test/login-lock-per-address.test.js
server/test/auth-logout-session.test.js
server/test/auth-messages.test.js
server/test/business-team.test.js
server/test/public-guard.test.js
server/test/public-requests.test.js
src/app/pages/requests/components/request-card/request-card.component.scss
src/app/pages/requests/components/request-card/request-card.component.spec.ts
src/app/core/services/base-entity-data.service.ts
src/app/core/services/base-entity-data.service.spec.ts
src/app/core/services/unit-registry.service.ts
src/app/core/services/unit-registry.service.spec.ts
server/test/auth-change-own-password.test.js
server/test/live.test.js
server/test/rate-limit-key.test.js
server/test/session-cutoff.test.js
server/test/shared-request-helpers.test.js
src/app/core/services/live.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
docs/workflow-kit/manifest.json
src/app/pages/public-request/public-request.page.ts
src/app/pages/public-request/public-request.page.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the public door still resolves the business from the slug only, stamps the guest actor and lets the guest read back only what its own token names; the change narrows what that read-back says (the name she typed, nothing from the customer record) and makes a draft link look like an unknown one. Sign-in, refresh and logout keep taking the user id from a signed token and never from a body.
- INV-2: preserves — every business-scoped query is untouched; the plan edits only the sign-in throttle, the session service and the password-reset service (none reads or writes another business) and the guest page's first catalog load, which still runs for a signed-in person.
- INV-5: preserves — `UnitRegistryService` only skips its first automatic taxonomy load on a signed-out `/book/` page; terms, keys and the registry keep their shape and still load after sign-in.
- INV-4: preserves — the stored request still passes `checkStoredDoc('requests', …)`; the new refusals happen before any write.
- INV-7: preserves — the new date and party-size refusals run before `assign` and the table hold; the table engine and the unique hold index are untouched.

## Reuse Check

- none — no new component, util, pipe, service or class: the plan edits the existing limiter key, sign-in throttle, session service, public route, request builder, request card style and the two root data services; the guest-page check is one private function in the existing base data service file.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: no list or empty state changes
- loading-and-error-states — exception — why: the guest page keeps its loading and failed states; the sign-in window keeps its existing locked message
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
- As an owner, I want a stranger's wrong guesses to lock only the stranger so that I can always sign in to run my service.
- As an owner, I want one budget per business on the public form whatever capitals are typed so that a bot cannot fill my request list.
- As a guest, I want my own status page to show the name I typed so that nobody learns a customer's name from a phone number.
- As an owner, I want "התנתקות" to end that session on the server so that a copied cookie stops working.
- As a guest on a phone, I want the booking page to load only what the form needs.

## Functional Requirements

### Must Have (P0)
- [ ] The sign-in lock counts wrong tries per (login name, address): 5 wrong tries lock that name for that address for 15 minutes (423 `ACCOUNT_LOCKED`, `retryAt`); other addresses are not locked; a known and an unknown name behave the same; a password reset (email or owner) and a good sign-in clear the lock.
- [ ] The public form limiter counts the link name in lower case.
- [ ] A public request's `guestName` is the name typed on the form; the customer record keeps its own name; the guest's status page shows the typed name.
- [ ] "התנתקות" ends the session of the cookie that signs out (not the user's other devices); a copied cookie of that session is refused with 401 `SESSION_ENDED`.
- [ ] The public form refuses a past date and a party above the kind's `maxPartySize` (400, nothing written); a draft profile's link answers as not found for the profile read and for a request.
- [ ] A very long guest name wraps inside the request card.
- [ ] A signed-out `/book/:slug` page starts no automatic catalog or unit load.

### Should Have (P1)
- [ ] The check row Q-D9-1 (per-address limits against a production-mode server) is in the post-fix checkup list.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change: the request card gains a wrapping rule; the guest page loses downloads; no dictionary key is added (the lock message, the "too many requests" answer and the 404 page already exist).
- Request card: `.rq-name` and its parent `.rq-who` get `min-inline-size: 0` and `overflow-wrap: anywhere` (logical properties only), nothing else changes.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Count wrong sign-in tries per name and address instead of per account — in the throttle service key the counter by `name|address` (`recordFailure(name, ip)`, `lockedUntil(name, ip)`, `clear(name, ip)`, new `clearName(name)` that removes every address of a name); the 5-tries / 15-minutes numbers and the memory cap stay — server/services/login-throttle.js
- [x] A2: Use that lock for every name in the sign-in route — read the address with `ipKeyGenerator(req.ip)`; before the user lookup answer 423 when `(name, address)` is locked; every failure path (unknown name, removed name, no password, wrong password) does one dummy-or-real hash check and calls `recordFailure`; success calls `clear`; stop writing `failedAttempts` and `lockedUntil` on the account (a success still clears old stored values) — server/routes/auth.js
- [x] A3: Unlock a name when its password is reset — `consumeResetToken` and the owner's team password reset call `clearName(user.name)` — server/services/password-reset.js, server/routes/business.js
- [x] A4: Prove the lock with the finding's own numbers and update the two old lock tests to the new rule — cases of the F-170 bullet; `server/test/auth-messages.test.js` and `server/test/business-team.test.js` no longer read `failedAttempts` or `lockedUntil` from the account but check the 423 answer and the clearing — server/test/login-lock-per-address.test.js, server/test/auth-messages.test.js, server/test/business-team.test.js
- [x] A5: Count the link name in lower case in the guest-form limiter — `ipAndSlugKey` lower-cases the slug; the F-165 cases are added next to the existing key tests — server/middleware/rate-limit.js, server/test/public-guard.test.js
- [x] A6: Store and show the name the guest typed — `createRequest` sets `guestName` to `input.guestName` when the request has no `clientId`, else the client's name as today; the customer record is still found by phone and never renamed — server/utils/request-create.js
- [x] A7: Refuse junk and hide draft links on the public form — in `POST /:slug/requests` answer 400 `BAD_REQUEST_INPUT` (issues `wanted.date`, `wanted.partySize`) for a date before today in Israel (`tb.wallOf(Date.now()).date`) and for a party above `config.rules.maxPartySize`; in `GET /:slug` and `POST /:slug/requests` answer 404 `NOT_FOUND` for a `draft` profile; suspended keeps its answers; the F-166 and F-169 cases, and the old draft cases of the test file changed to 404 — server/routes/public.js, server/test/public-requests.test.js
- [x] A8: Give every sign-in its own session id and end it on sign-out — refresh tokens carry `sid` (a random 24-character hex id made at sign-in and kept when the token is renewed); `POST /logout` reads the cookie, stores `{ sid, until }` in `revokedSessions` of the user (newest 20, dropped when older than 30 days) and clears the cookie; `isSessionEnded` also answers true for a revoked `sid`; cookies with no `sid` keep working — server/models/user.model.js, server/services/sessions.js, server/routes/auth.js
- [x] A9: Prove the sign-out with a copied cookie — cases of the F-143 bullet — server/test/auth-logout-session.test.js
- [x] A10: Wrap a very long guest name inside the request card — `.rq-who` and `.rq-name` get `min-inline-size: 0` and `overflow-wrap: anywhere`; spec case of the second Done-when item — src/app/pages/requests/components/request-card/request-card.component.scss, src/app/pages/requests/components/request-card/request-card.component.spec.ts
- [x] A11: Stop the guest booking page from downloading the catalog — a private `isGuestPage(path)` (true when the path starts with `/book/`) in the base data service file; the constructor starts its automatic load only when it is false (`inject(Location).path()`); `UnitRegistryService`'s constructor does the same for its taxonomy load; sign-in already reloads every data service, so a person who signs in later is not affected; spec cases of the third and fourth Done-when items — src/app/core/services/base-entity-data.service.ts, src/app/core/services/base-entity-data.service.spec.ts, src/app/core/services/unit-registry.service.ts, src/app/core/services/unit-registry.service.spec.ts

## Technical Considerations
- Security surface (one line): narrows what a stranger can do at the sign-in window (no account lock-out from another address), at the public form (one limit per business, no customer name, no junk, no draft link) and after sign-out (the copied session cookie dies).
- Backend / API: no new route; `POST /auth/login`, `POST /auth/logout`, `GET` and `POST /public/:slug…` change what they answer in the cases above; the 429 and 423 bodies are unchanged.
- Auth and security surface: this plan changes sign-in lock, session end and the public door. The lock lives in memory (as the unknown-name lock already does): a restart forgets it; the per-address limiter (10 sign-ins per 15 minutes) and the 5-try pair lock together allow 5 guesses per name per address per 15 minutes; there is no account-wide ceiling on purpose, because any ceiling that adds up addresses brings the lock-out back with a few addresses. Sign-out ends one session by its `sid`; the 15-minute access token already issued still works until it expires (as plan 871 describes), `יציאה מכל המכשירים` still ends everything at once. The address comes from `req.ip` with `trust proxy 1` (as today); the live host's proxy chain is not re-tested here.
- Validation: the new refusals use the existing `BAD_REQUEST_INPUT` answer shape; no schema file changes (`wantedSchema` stays as it is; the rule check lives in the route).
- Data / migration: none stored needs changing: `revokedSessions` is an optional field only sign-outs write; old `failedAttempts` / `lockedUntil` values are ignored by sign-in and cleared at the next good sign-in. Code-only fix, no hold.
- F-168 only removes the automatic catalog and unit downloads on `/book/`; the page still makes the profile call, the static dictionary file and the one session-restore probe that fails with 401 for a signed-out visitor.

## Out of Scope
- The failing session-restore probe and the dictionary-override call on the guest page (they must run on every page to restore a signed-in person).
- Limits on the read-back routes `GET /public/:slug` and `GET /public/:slug/requests/:token` (192-bit tokens; the finding calls guessing not realistic).
- The live host's proxy header handling for `X-Forwarded-For` (checked by Q-D9-1 only for the limits).
- Ending the 15-minute access token at sign-out (would need a per-request session lookup).
- Stopping a stranger from attaching fake requests to a known customer's phone (the owner sees the typed name and the existing "לא מתאים" verdicts); only the name leak is closed.

## Critical Questions
- Q: Lock by account, by address, or by both together? A: decided by Planner (recommended): by name and address together, as the cause's fix direction says; no account-wide ceiling.
- Q: Does a lock survive a server restart? A: decided by Planner (recommended): no (in memory, like the unknown-name lock today).
- Q: Which sign-out ends which sessions? A: decided by Planner (recommended): only the one that signed out; "יציאה מכל המכשירים" is unchanged.
- Q: Draft link: 404 or keep the name? A: decided by Planner (recommended): 404 for a draft on read and on write; a suspended business keeps its closed-page answer so its guests are told.
- Q: Q-D9-1 (Dandan: one check of the per-address limits against a production-mode server before go-live)? A: (Human, 2026-12-16, Q-D9-1 in FINAL/01-bugs.md section 4) a check row, run once by the loop before go-live; no server code, since the limits exist and are skipped only when `NODE_ENV` is `development`.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-32, findings F-170, F-165, F-166, F-143, F-167, F-168, F-169; decision Q-D9-1.
- behaviour: the sign-in lock is per login name and address together (5 tries, 15 minutes), kept in memory, with no account-wide ceiling.
- behaviour: a reset of the password (by email or by the owner) clears the lock of that name for every address.
- behaviour: the guest request keeps the name the guest typed in `guestName`; the customer record keeps its own name.
- behaviour: sign-out ends the signing-out session only, by session id; old cookies without a session id keep working until they expire.
- behaviour: a past date and a party above the kind's `maxPartySize` answer 400; no hard upper bound is added when a kind has no `maxPartySize`.
- behaviour: a draft link answers 404 on the profile read and on a request; a suspended link keeps its closed-page answer.
- behaviour: the guest page skips the automatic catalog and unit loads by its `/book/` address; other pages load as before.
- behaviour: no hold: no stored data is changed (the new fields are optional and written only by new sign-outs).
- size: 21 files (2 new, 19 changed) — larger than the usual 8 because seven findings of one cause (the two public doors) touch sign-in, sessions, the public route, one card style and two root data services; each task is small and independent.
- evidence: server vitest run on 25 auth/public/session test files -> 380 passed, 1 failed (the new test used a request kind that does not exist); after the fix test/public-requests -> 33 passed.
- evidence: ng test --include on request-card, base-entity-data, unit-registry, live, menu-dish-cost, recipe-cost, recipe-export, taxonomy-store, public-request specs -> 208 SUCCESS; pnpm run build -> exit 0.
- behaviour: a date before today now answers BAD_REQUEST_INPUT (issue wanted.date) instead of plan 934's PAST_DATE; a time already passed today still answers PAST_DATE.
- behaviour: a session cookie signed before this plan gets a session id when it is next renewed.
- note: the F-169 catering case uses the event request kind (there is no catering kind).
- scope extended: src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.spec.ts — ask 952-1, approved by the advisor.
- behaviour: on the booking page a party size above the chosen kind's maximum is lowered to that maximum (on a kind switch and on first load) — reverse: drop the upper clamp in `withinRules`.
