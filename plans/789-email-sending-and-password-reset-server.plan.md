# Plan 789 — Email sending and password reset (server)

Status: draft
Depends-on: 788
Snapshot: 10f1788c

## Problem Statement

A cook who forgets the password is locked out for good: there is no reset, no email sending anywhere in the server, and the only fix is the Human editing the database by hand. For a pilot with real kitchens this is the first support call. This plan builds the whole server side: one mail service (reused later by staff invitations, plan 791, and quotes), a self-service reset by emailed link for any user with a real email, a route for an owner to set a staff member's password (staff have no real email: the server stores the placeholder `<id>@staff.foodvibe.invalid`, `server/routes/business.js:26,369`), a route for the platform admin to send an owner a reset link, and the ending of a user's old sessions when the password changes. The screens are plan 790.

Passwords stay as they are today. Sign-up and add-staff send the browser-computed `saltHex:hashHex` string (`hashPassword` in `src/app/core/utils/auth-crypto.ts`), the server checks its shape with `isValidPasswordHash` (`server/utils/username.js`) and stores it as `passwordHash` unchanged; login sends the plain password and `verifyPbkdf2` in `server/routes/auth.js` re-derives it with the stored salt. The reset routes store the new value exactly the way `/signup` does. Plan 788 (lands first) only upgrades legacy unsalted hashes inside the login verification block of `auth.js`; this plan does not touch that block.

Verified in the code (audit entry P-03 is accurate): auth routes are signup, login, refresh, accept-terms, switch-business, logout, guest; team routes are list, add, remove only; no mail code or mail package exists in `server/`.

## Goals & Success Criteria

**Primary:** the server can send an email through a free-tier provider; a reset request never reveals whether an email is registered; a single-use, one-hour link sets a new password; after any reset every older refresh cookie of that user stops working; an owner can set a staff member's password; the platform admin can send an owner a link.

- [auto] `cd server && npx vitest run server/test/mail.test.js` → `Test Files  1 passed (1)`
- [auto] `cd server && npx vitest run server/test/password-reset.test.js` → `Test Files  1 passed (1)`
- [auto] `pnpm run test:server` → exit 0 (the invariants test and the existing auth and team tests still pass)
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [human] Brevo is set up (free account, one verified sender address, no domain needed) and the Human has set `MAIL_PROVIDER=brevo`, `MAIL_API_KEY`, `MAIL_FROM` and `PUBLIC_BASE_URL` on the Render service and in `server/.env` for the slot. Until this is done the code is safe: outside production a missing key only logs the message, in production it sends nothing and logs no body. The real email is checked end to end in plan 790.

## Execution Mode
- Parallel: yes — shares files with open plans, listed under Technical Considerations; all of their edits are additive.
- Concurrent plans: 734, 768 (server routes), 683, 767 (`render.yaml`)
- Isolated DB: no — four nullable fields are added to the user document; no stored data is reshaped.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/mail.js
server/services/password-reset.js
server/services/sessions.js
server/utils/user-email.js
server/models/user.model.js
server/routes/auth.js
server/routes/business.js
server/routes/admin.js
server/breadcrumbs.md
server/test/mail.test.js
server/test/password-reset.test.js
render.yaml
docs/workflow-kit/manifest.json
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the owner route targets a staff user whose `businessId` equals the owner's token business (never a business named by the request) and goes through `ownerOnly`; the admin route sits behind `requirePlatformAdmin`; the self-service routes touch no business data.
- INV-4: preserves — no entity shape changes; the four new fields are server-only fields of the Mongoose `User` model, which is not part of the generic entity contract; request bodies are validated in the route like `/auth/signup`.
- INV-2: preserves — `server/services/**` is touched only by new files that read and write the user document; no tenancy copy, master sync or scoped query is changed.

## Reuse Check

- `server/services/mail.js` `sendMail` — family: none — rung: 4 — why: no mail code exists and `docs/brain/component-families.md` has no family for sending email; one adapter map keeps the provider swappable and plans 791 and 792 reuse it.
- `server/services/password-reset.js` — family: server-auth — rung: 3 — why: extends the auth family with the reset token (issue, mail, consume), shared by the auth route and the admin route.
- `server/services/sessions.js` `revokeAllSessions` — family: server-auth — rung: 3 — why: the one place that ends a user's sessions; plan 791 calls it too.
- `server/utils/user-email.js` — family: server-auth — rung: 3 — why: `STAFF_EMAIL_DOMAIN` moves here from `routes/business.js` so the mail code can tell a placeholder from a real address.

## Adopt Check

- server/services/mail.js sendMail — verdict: skip — why: a thin wrapper over one HTTPS call per provider; Node's built-in `fetch` does the job and an SMTP package is useless (the free host blocks SMTP ports); no npm package is added. Node's built-in `fetch`, `crypto` and `AbortSignal.timeout` do the job (engines `node >=22`), and an SMTP package is useless because the free hosting tier blocks outbound SMTP ports.

## Defaults

- one-breakpoint-set — exception — why: server-only plan, no stylesheet or screen; the screens are plan 790.
- disabled-explains-why — exception — why: server-only plan, no control; the screens are plan 790.
- row-action-icons — exception — why: server-only plan, no list row; the row buttons are plan 790.
- tooltip-tap-dismiss — exception — why: server-only plan, no tooltip; the tooltips are plan 790.
- confirm-destructive-action — exception — why: server-only plan, no screen; the confirm before an owner or admin reset is in plan 801.
- empty-state-on-list — exception — why: server-only plan, no list.
- loading-and-error-states — exception — why: server-only plan, no screen; the screens are plans 790 and 801.
- app-list-container — exception — why: server-only plan, no list.

Note (Planner, 2026-12-02): the screens were split after this plan was written — plan 790 holds the forgot-password and set-new-password pages, plan 801 holds the owner's and the platform admin's reset actions. Where this plan says "plan 790" for the team screen or the admin screen, read plan 801.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `STAFF_EMAIL_DOMAIN`, `ownerOnly` and `teamLimiter` in `server/routes/business.js`; `loginLimiter`, `skipInDevelopment`, the `/refresh` handler and `verifyPbkdf2` in `server/routes/auth.js` (plan 788 edits the login verification block only).

## User Stories
- As a chef who owns a kitchen, I want to get a link by email when I forget my password so that I can get back in without calling anyone.
- As a chef who owns a kitchen, I want to give one of my cooks a new password myself so that a cook who forgot his password is back at the stove the same minute.
- As a chef whose email never arrived, I want the platform admin to be able to send me a fresh link so that I am not locked out for good.
- As a chef, I want every other device to be signed out when the password changes so that a lost phone cannot keep reading my prices.

## Functional Requirements

### Must Have (P0)
- [ ] One mail service `sendMail({ to, subject, html, text })` over a provider's HTTPS API with `fetch`; provider chosen by `MAIL_PROVIDER`; no key outside production logs and answers ok.
- [ ] `POST /api/v1/auth/forgot-password` always answers the same, rate-limited, never reveals whether the email exists.
- [ ] `POST /api/v1/auth/reset-password` sets the new password from a single-use, 60-minute token stored hashed.
- [ ] `revokeAllSessions(userId)` and the refresh check: refresh cookies issued before a reset stop working.
- [ ] `PUT /api/v1/business/team/:userId/password`: the owner sets a staff member's password.
- [ ] `POST /api/v1/admin/users/:userId/reset-link`: the platform admin sends an owner a link, to the owner's own address only.

### Should Have (P1)
- [ ] A second request for the same account within two minutes sends nothing new and still answers the same.

### Nice to Have (P2)
- [ ] none (see Out of Scope).

## UI/UX Notes
- No screen in this plan. Page recipe: none — server-only plan; the screens are plan 790.
- The Hebrew email text lives in `server/services/password-reset.js` (the server cannot use `translatePipe`); the browser dictionary keys are added by plan 790.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: One mail service so every email the product sends goes through the same code — `sendMail({ to, subject, html, text })` in `server/services/mail.js`; reads `MAIL_PROVIDER` (`brevo` default, `resend`), `MAIL_API_KEY`, `MAIL_FROM` at call time; one adapter object per provider with `build({ from, to, subject, html, text })` returning `{ url, headers, body }` (Brevo: `POST https://api.brevo.com/v3/smtp/email`, header `api-key`, body `{ sender: { email, name }, to: [{ email }], subject, htmlContent, textContent }`, `MAIL_FROM` parsed from `Name <address>` or a bare address; Resend: `POST https://api.resend.com/emails`, `Authorization: Bearer`, body `{ from, to: [to], subject, html, text }`); `fetch` with `AbortSignal.timeout(10000)`; returns `{ ok: true }` or `{ ok: false, error }` and never throws; non-2xx → `{ ok:false, error:'MAIL_HTTP_<status>' }` and a `warn` log `mail.send.failed` with the status only (never the address, subject or body); no `MAIL_API_KEY` and `NODE_ENV` not production → logs `mail.skipped` at `info` with `to`, `subject` and the `text` (so the dev sees the reset link in the server log) and returns `{ ok:true, skipped:true }`; no key in production → `{ ok:false, error:'MAIL_NOT_CONFIGURED' }` and a `warn` with no body (a reset link in a production log is an account-takeover key); an unknown `MAIL_PROVIDER` → `{ ok:false, error:'MAIL_PROVIDER_UNKNOWN' }`. — `server/services/mail.js`, `server/test/mail.test.js` (stubs global `fetch`; covers both adapter bodies, each failure above, and that the key never appears in a log line).
- [x] A2: Tell a real email address from the placeholder given to staff — move `STAFF_EMAIL_DOMAIN` into `server/utils/user-email.js` with `hasRealEmail(user)` (true when `email` is a non-empty string not ending with the placeholder domain); `server/routes/business.js` imports the constant instead of declaring it (behaviour unchanged). — `server/utils/user-email.js` (new), `server/routes/business.js`.
- [x] A3: One place that ends a user's sessions — add `sessionsValidFrom` (Number, default null) to the user model, and in `server/services/sessions.js`: `revokeAllSessions(userId)` sets `sessionsValidFrom` to `Date.now()` with one `updateOne` (also usable inside a larger update through the exported `sessionsCutoff()` that returns `Date.now()`), and `isSessionEnded(user, payload)` returns true when `user.sessionsValidFrom` is set and `payload.iat < Math.floor(user.sessionsValidFrom / 1000)`. Refresh tokens are stateless signed cookies (30 days) with no server-side list, so this cut-off time is the smallest correct revocation. In `POST /refresh` in `server/routes/auth.js`, after the user is loaded and before the blocked check passes through, `isSessionEnded` true → `401 { error: 'SESSION_ENDED' }` and the cookie is cleared exactly like the existing blocked branch (the client already signs out on a 401 from refresh). A cookie signed in the same second as the reset still passes (accepted: one second). Accepted by the Human, 2026-12-02: an access token issued before the reset stays valid until it expires, at most 15 minutes, because `verifyToken` reads no database. `/login` after the reset signs a new cookie and works. — `server/models/user.model.js`, `server/services/sessions.js` (new), `server/routes/auth.js`.
- [x] A4: Store a hashed, expiring, single-use reset token on the user — add `resetTokenHash` (String, default null), `resetTokenExpiresAt` (Number, default null), `resetRequestedAt` (Number, default null) to the user model. In `server/services/password-reset.js`: `issueResetToken(user)` makes `crypto.randomBytes(32).toString('base64url')`, stores its SHA-256 hex and `Date.now() + 60 * 60 * 1000` on the user (a new token replaces the old one, so only the newest link works) and returns the plain token; `consumeResetToken(token, clientHash)` hashes the token, finds the user by `resetTokenHash`, refuses (returns `null`) when none, expired, removed (`removedAt`) or without a business, otherwise in one `updateOne` sets `passwordHash` to `clientHash` (the already-validated `saltHex:hashHex` string, stored the way `/signup` stores it), clears the three reset fields and `failedAttempts` / `lockedUntil`, sets `sessionsValidFrom` through `sessionsCutoff()`, and returns the user id; `sendResetMail(user, token)` builds the link `<base>/reset-password#token=<token>` (the token sits after `#`, so it never reaches a server request log), where `<base>` is `PUBLIC_BASE_URL` without a trailing slash, outside production falling back to the first entry of `ALLOWED_ORIGIN` (`http://localhost:4200`); in production without `PUBLIC_BASE_URL` no mail is sent and an `error` event `auth.reset.no_base_url` is logged; the subject and body are fixed Hebrew text in this file (RTL `<div dir="rtl">` html plus a plain-text copy): subject "איפוס סיסמה ל-FoodVibe", body "קיבלנו בקשה לאיפוס הסיסמה. הקישור תקף לשעה ופועל פעם אחת. אם לא ביקשת — אפשר להתעלם מהמייל, הסיסמה לא תשתנה." plus the link. — `server/models/user.model.js`, `server/services/password-reset.js` (new).
- [x] A5: Let a user ask for a reset link without revealing whether the email exists, and set the new password from it — in `server/routes/auth.js`: `POST /forgot-password` (own limiter `forgotLimiter`: 5 per hour per IP, `skip: skipInDevelopment`, built with `createRateLimiter`) takes `{ email }`; a non-string or badly formed email still answers `200 { ok: true }`; the route answers `200 { ok: true }` FIRST and does the lookup, token and mail afterwards (so a known address and an unknown one take the same time); the follow-up work runs only for a user with `hasRealEmail`, no `removedAt`, a `businessId`, and `resetRequestedAt` more than 2 minutes ago, sets `resetRequestedAt`, issues the token, sends the mail; every failure is caught and logged (`auth.forgot.failed`), never sent to the caller; log lines carry the user id only, never the address. `POST /reset-password` (own limiter `resetLimiter`: 10 per 15 minutes per IP, `skip: skipInDevelopment`) takes `{ token, password }`; `password` must pass `isValidPasswordHash` (the browser-hashed `saltHex:hashHex`, the same as sign-up) else `400 INVALID_PASSWORD_FORMAT`; a missing or non-string token, or one `consumeResetToken` refuses → `400 RESET_LINK_INVALID` (one code for unknown, expired and used); success → `200 { ok: true }`, no session is opened (the user signs in with the new password). — `server/routes/auth.js`.
- [x] A6: Let the owner set a new password for a staff member, and the platform admin send an owner a reset link — in `server/routes/business.js`: `PUT /team/:userId/password`, `verifyToken, ownerOnly, teamLimiter`, body `{ password }` must pass `isValidPasswordHash` else `400 INVALID_PASSWORD_FORMAT`; target is found by `{ _id: userId, businessId: req.user.businessId }` (never a business from the request), `404 NOT_FOUND` when absent or `removedAt`, `403 CANNOT_RESET_OWNER` when the target's `businessRole` is `owner`; success sets `passwordHash` to the sent value (as the add-staff route stores it), `failedAttempts: 0`, `lockedUntil: null`, calls `revokeAllSessions`, logs `business.team.password_reset` with the staff id, answers `{ ok: true }`; the password stays as set, with no forced change at next login (Human, 2026-12-02). In `server/routes/admin.js`: `POST /users/:userId/reset-link`, `verifyToken, requirePlatformAdmin`; the target must exist, not be removed, have `businessRole: 'owner'` and `hasRealEmail` else `404 NOT_FOUND` / `400 NO_EMAIL`; a request inside the 2-minute window answers `429 TOO_SOON`; otherwise `issueResetToken`, `sendResetMail`, answers `{ ok: true }` when the mail service answered ok and `502 { error: 'MAIL_FAILED' }` when it did not; the link is never returned to the admin; logs `auth.reset.admin_sent` with the admin id and the target id. Tests for A3–A6 in `server/test/password-reset.test.js`: the same 200 for a known and an unknown address; the token is stored as a hash (the plain token is not in the document); expired, reused and replaced tokens refused; a new password works at login and the old one does not; the old refresh cookie answers 401 `SESSION_ENDED` after a reset and a new login works; a staff user, a removed user and a user without a business get no mail; the owner route refuses another business's staff and an owner target; staff and consultants get 403 on it; the admin route refuses a non-admin; `sendMail` is stubbed so no network call is made; because the forgot route answers before it works, the test waits for the stub to be called. — `server/routes/business.js`, `server/routes/admin.js`, `server/test/password-reset.test.js` (new).
- [x] A7: Tell the Human which settings to add and keep the folder map true — append `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM` (each `sync: false`, comment: set by hand in the Render dashboard, never commit a value) to `render.yaml`; add `services/mail.js`, `services/password-reset.js`, `services/sessions.js`, `utils/user-email.js` and the new routes to `server/breadcrumbs.md`. `PUBLIC_BASE_URL` is already declared in `render.yaml`. — `render.yaml`, `server/breadcrumbs.md`.

## Technical Considerations
- Dependencies: plan 788 (login verification block of `auth.js`). Nothing else: passwords are stored as today.
- New files needed: `server/services/mail.js`, `server/services/password-reset.js`, `server/services/sessions.js`, `server/utils/user-email.js`, `server/test/mail.test.js`, `server/test/password-reset.test.js`.
- Model changes: `User` gets `resetTokenHash`, `resetTokenExpiresAt`, `resetRequestedAt`, `sessionsValidFrom` (default null). No Zod schema: the user is not a generic entity.
- Backend / API: new `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`, `PUT /api/v1/business/team/:userId/password`, `POST /api/v1/admin/users/:userId/reset-link`; changed `POST /api/v1/auth/refresh` (new 401 `SESSION_ENDED`). Dedicated endpoints, not the generic contract, because they are credential operations on the server-only user document (same reason as every existing `/auth` route).
- Auth and validation: forgot and reset are public with IP limits (5 per hour, 10 per 15 minutes; skipped only in development like the existing limiters) plus the 2-minute per-account window; reset body validated with `isValidPasswordHash` and a string token; owner route `ownerOnly` + `teamLimiter`, target scoped to the token's business; admin route `requirePlatformAdmin`. Staff and consultants cannot reset anyone.
- Security surface: new secret env vars `MAIL_API_KEY`, `MAIL_PROVIDER`, `MAIL_FROM` (names only; the Human sets values; never printed or committed); a token that works as a password (32 random bytes, only its SHA-256 stored, 60 minutes, single use, replaced by the next request, carried after `#` so no server or proxy log sees it); same answer and timing for known and unknown emails; no email address or token in any log line; the admin route never returns the link, so a platform admin cannot take over an owner account through it; in production an unset key sends nothing and logs no body; a reset clears the lockout so a locked-out owner can recover; a failing provider is a logged warning, never a 500 to the public routes; a current access token lives up to 15 minutes after sessions end (accepted, Human 2026-12-02).
- Data / migration: none to run; existing users simply lack the four fields (read as null). A user with the staff placeholder email is never mailed.
- Project checks: Reuse Check done above; `server/breadcrumbs.md` in scope; no new collection so `server/routes/generic.js` is not needed; `[auto]` log-query and `pnpm run build` items present. Open plans sharing files (additive edits): 734 (`server/routes/business.js`), 768 (`server/routes/admin.js`), 683 and 767 (`render.yaml`); sibling program plans: 788 (`server/routes/auth.js`, login block only), 790 (screens, calls these routes), 791 (staff invitation, reuses `sendMail` and `revokeAllSessions`).

## Out of Scope
- The screens (forgot-password link, set-new-password page, team and admin buttons): plan 790.
- Staff invitation by email and an optional staff email field: plan 791, which reuses `sendMail` and `revokeAllSessions`.
- Follow-up: email verification at sign-up and a "change my email" screen; admin edits an owner's email.
- Follow-up: a signed-in "change my password" screen; a forced password change at next login.
- Follow-up: instant revocation of the 15-minute access token (needs a database read in `verifyToken` on every request).
- Follow-up: templates for quotes and notifications, a mail queue with retries, bounce handling.
- Any paid tier; the provider's free tier only (Brevo, one verified sender, no domain).
- The sign-up form: it already requires an email, checks its format and refuses a duplicate (`EMAIL_TAKEN`, unique index).

## Critical Questions
- Q: Which mail provider and sender address? (a) Brevo free tier, one verified sender, no domain (recommended) (b) Resend, needs a domain A: (a) Brevo (Human, 2026-12-02)
- Q: Does the Human own a domain? A: no (Human, 2026-12-02)
- Q: May an owner-set or admin-set password stay with no forced change at the next login? A: yes, no forced change (Human, 2026-12-02)
- Q: With no mail key in production, may `sendMail` fail with nothing logged instead of logging the message? A: yes (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-03. Decisions: Human 2026-12-02.
- Step 0: drift reported; symbols STAFF_EMAIL_DOMAIN, ownerOnly, teamLimiter, loginLimiter, skipInDevelopment, /refresh, verifyPbkdf2 all present: ok.
- node --test equivalents: vitest server/test/mail.test.js + password-reset.test.js -> 23 passed (twice). pnpm run build -> exit 0; pnpm run lint -> 0 errors; lint:icons ok; override-check ok; plan-ledger ok; breadcrumbs clean; kit-manifest-check ok (0 unclassified).
- Test note: forgot-password answers before it works, so tests wait for the sendMail stub; refresh cookies in tests are signed with a past iat (a same-second cookie passes by design).
- scope extended (approved 789-1): docs/brain/component-families.md — four Reuse Check rows (mail, password-reset, sessions, user-email).
