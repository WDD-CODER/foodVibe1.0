# Plan 875 — A reset must choose a new password; the quote link opens the quote on a local slot

Status: draft
Depends-on: none
Snapshot: 921b98b5

## Problem Statement

Two findings from the Human's email cards on 2026-12-05 (pilot program, branch `orch/pilot-w2cat` served on wt-3):

1. **E2 — reset to the same password.** "We're not supposed to allow the user to sign up a new password exactly the same as the old password. If it's the same as the old password that it came to renew, we must tell them you must use a new password." Today `/reset-password` accepts any valid password. It cannot tell, because the browser sends a freshly salted PBKDF2 hash (`password-reset.service.ts` → `hashPassword`), and a fresh salt never matches the stored one.
2. **E3 — the quote email's link opens the dashboard.** The client quote page `/q/<token>` is a server page (`server/app.js:267`, `app.use('/q', quotePageRouter)`). On Render the app and the server share one origin, so the link works. On a local slot the link's origin is the frontend dev server (4200–4203), which has no `/q` route and no proxy, so the Angular wildcard `**` redirects to `dashboard`. The "פתיחת התצוגה של הלקוח" button (`EventQuoteService.linkOf`, `window.location.origin + /q/<token>`) has the same problem locally.

## Goals & Success Criteria

**Primary:** a reset with the current password is refused with a clear Hebrew message and the link stays usable; on a local slot the quote link from the email and from the event's quote card opens the client's quote page.

- [auto] `pnpm run test:server` → exit 0, including the updated `server/test/password-reset.test.js`: a reset with a plain password equal to the current one answers `400 { error: 'PASSWORD_SAME_AS_OLD' }`, leaves `passwordHash`, `resetTokenHash` and `resetTokenExpiresAt` unchanged (the same link still works with a different password afterwards); a different valid password is stored as a `saltHex:hashHex` value that `/login` accepts with that password, and the old password is refused; a password shorter than 8 characters or without a letter and a digit answers `400 INVALID_PASSWORD_FORMAT`; a used or expired token still answers `RESET_LINK_INVALID`; the codes list check still passes with `PASSWORD_SAME_AS_OLD` in `shared/auth-error-codes.json`.
- [auto] `pnpm run test:ci` → exit 0, including `src/app/core/services/password-reset.service.spec.ts` (the request body carries the trimmed plain password, not a hash), `src/app/core/utils/auth-messages.util.spec.ts` (`PASSWORD_SAME_AS_OLD` → `auth_msg_password_same_as_old`, no next-step action) and `src/app/core/guards/quote-link.guard.spec.ts` (with `apiUrl` `http://localhost:3003` the guard sends the browser to `http://localhost:3003/q/abc` and returns false; with an empty `apiUrl` it returns false and does not navigate).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — same password refused: on a local slot press «שכחתי סיסמה», open the emailed link, type your current password twice → the message «הסיסמה החדשה חייבת להיות שונה מהסיסמה הנוכחית» shows under the form and the page stays on the form; then type a different password → it is saved and the new one signs you in.
- [human] Card — quote link on the PC: on an event press «שליחה בדוא״ל» on the client quote card to your own address and open the link from the email on the PC; also press «פתיחת התצוגה של הלקוח» → both open the client's quote page, not the dashboard.

## Execution Mode
- Parallel: yes — shares only append-only files (`dictionary.json`, `app.routes.ts`, breadcrumbs, the error-code list) with other plans.
- Concurrent plans: 865, 868 (run `pilot-w3`; they touch neither auth nor quotes).
- Isolated DB: no.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/routes/auth.js
server/services/password-reset.js
server/test/password-reset.test.js
server/utils/username.js
server/breadcrumbs.md
shared/auth-error-codes.json
src/app/core/services/password-reset.service.ts
src/app/core/services/password-reset.service.spec.ts
src/app/core/utils/auth-messages.util.ts
src/app/core/utils/auth-messages.util.spec.ts
src/app/core/guards/quote-link.guard.ts
src/app/core/guards/quote-link.guard.spec.ts
src/app/core/guards/breadcrumbs.md
src/app/core/breadcrumbs.md
src/app/app.routes.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership or money rule; only how a reset password is checked and stored.
- INV-2: preserves — the reset is still found by its token hash only; no query changes its business scope.
- INV-4: preserves — the reset body is validated on the server (`password` string rules) before any write.

## Reuse Check

- `quoteLinkGuard` (a functional `CanActivateFn` for the route `q/:token`) — family: guards — rung: 4 — why: no existing guard sends the browser to a server page; it reuses `environment.apiUrl`, the same base every service uses. It is reached only where the app, not the server, answers `/q/...` (local slots, the remote link without a proxy); on Render the server answers first (`server/app.js:267` is before the `app.get('*')` fallback).
- Server password check — family: server-auth — rung: 2 — why: reuses `verifyPbkdf2` and `derivePasswordHash` already in `server/routes/auth.js` (login and plan 788 use them); no new hashing code.

## Adopt Check
- none — why: no package is added.

## Defaults

- loading-and-error-states — exception — why: no new data request; the reset form's existing loading and error states (plans 790, 870) only gain one more message.
- one-breakpoint-set — exception — why: no layout or style change.
- house-tooltip — exception — why: no new control.
- unsaved-changes-on-leave — exception — why: no new form.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As an owner who forgot a password, when I reset it I want to be told if I typed my old password, so the reset really changes it.
- As the Human validating on the PC, I want the quote link from the email and from the quote card to open the quote, as it will for the client.

## Functional Requirements

### Must Have (P0)
- [ ] Client: `PasswordResetService.setNewPassword` posts `{ token, password: plain.trim() }` — the plain password, as `/login` already does — and no longer calls `hashPassword`.
- [ ] Server `/reset-password`: validates `password` as a string of 8–128 characters with at least one letter and one digit (`isValidPlainPassword` beside `isValidPasswordHash` in `server/utils/username.js`); otherwise `400 INVALID_PASSWORD_FORMAT`.
- [ ] `consumeResetToken(token, plain)`: finds the user by the token as today; if `verifyPbkdf2(plain, user.passwordHash)` is true, returns `{ error: 'PASSWORD_SAME_AS_OLD' }` without any write (the token stays valid); otherwise stores `await derivePasswordHash(plain)` with the same `$set` as today. `verifyPbkdf2` and `derivePasswordHash` move from `server/routes/auth.js` to `server/services/password-reset.js` exports (or a small shared module inside the scope) so both use one copy. A user with no `passwordHash` skips the same-password check.
- [ ] The route answers `400 { error: 'PASSWORD_SAME_AS_OLD' }` for that result.
- [ ] `shared/auth-error-codes.json` gains `"PASSWORD_SAME_AS_OLD": "reset: the new password is the current one"`.
- [ ] `authMessageFor`: `PASSWORD_SAME_AS_OLD` → key `auth_msg_password_same_as_old` = «הסיסמה החדשה חייבת להיות שונה מהסיסמה הנוכחית», no next-step action; the reset page shows it in its form-message area (no page change needed beyond the mapping).
- [ ] `quoteLinkGuard` in `src/app/core/guards/quote-link.guard.ts`: reads `token` from the route; when `environment.apiUrl` is non-empty, calls `window.location.replace(`${apiUrl}/q/${encodeURIComponent(token)}`)`; always returns `false`. Route `{ path: 'q/:token', canActivate: [quoteLinkGuard], children: [] }` added before `**` in `src/app/app.routes.ts`.

### Should Have (P1)
- none.

### Nice to Have (P2)
- none.

## UI/UX Notes
- New dictionary key: `auth_msg_password_same_as_old`: «הסיסמה החדשה חייבת להיות שונה מהסיסמה הנוכחית».

## Atomic Sub-tasks
- [x] A1: Server — plain-password validation, same-password check before the token is used, new hash on the server; error code; tests in `server/test/password-reset.test.js` — server/utils/username.js, server/services/password-reset.js, server/routes/auth.js, shared/auth-error-codes.json, server/test/password-reset.test.js
- [x] A2: Client — send the plain password; map `PASSWORD_SAME_AS_OLD`; the Hebrew key — src/app/core/services/password-reset.service.ts, src/app/core/services/password-reset.service.spec.ts, src/app/core/utils/auth-messages.util.ts, src/app/core/utils/auth-messages.util.spec.ts, public/assets/data/dictionary.json
- [x] A3: Quote link — `quoteLinkGuard`, its spec and the `q/:token` route — src/app/core/guards/quote-link.guard.ts, src/app/core/guards/quote-link.guard.spec.ts, src/app/app.routes.ts
- [x] A4: Maps — breadcrumbs for the guard and the moved helpers; component-families row for the guard; regenerate inventory with `node scripts/inventory.mjs` — server/breadcrumbs.md, src/app/core/guards/breadcrumbs.md, src/app/core/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- The reset body now carries the plain password over HTTPS, exactly like `/login` does today; the server derives the stored hash with a fresh 16-byte salt (same `saltHex:hashHex` format), so the stored value never changes shape. Sign-up and the owner's staff-password form keep sending hashes (out of scope).
- The same-password check runs before the token is consumed, so refusing does not burn the link; the existing reset limiter still caps tries.
- The guard never runs on Render for `/q/...` (the server answers first); on GitHub Pages it sends the browser to the Render server's `/q/...`, which is also right.

## Out of Scope
- A "change password" screen for a signed-in user (none exists today).
- The owner setting a staff member's password (`PUT /team/:userId/password`) — the owner does not know the old one.
- Remembering older passwords (only the current one is compared).
- Changing `PUBLIC_BASE_URL` or the email text.

## Critical Questions
- none open (decisions logged in Execution Notes).

## Execution Notes
- behaviour: the reset page sends the plain password (like `/login`) so the server can compare it with the current one; the alternative (the server handing out the old salt) would leak a hash input to anyone holding a link — rejected.
- behaviour: the quote-link fix is an app route that forwards to the server's `/q` page, not a dev-server proxy: one change works on every slot port and on the remote link, with no per-slot proxy file.
- Runs on run branch `orch/pilot-w3` (the reset and quote code from plans 789, 790 and 829 is there, not on main).
- Evidence: pnpm run build -> 0; pnpm run lint -> 0 (0 errors); pnpm run test:server -> 0 (3578 passed); pnpm run test:ci -> 0 (4570 SUCCESS).
- No guards/breadcrumbs.md created (leaf folder; breadcrumbs-check forbids it): the guard row is in src/app/core/breadcrumbs.md.
