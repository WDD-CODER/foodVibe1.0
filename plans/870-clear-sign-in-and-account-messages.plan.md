# Plan 870 — Clear sign-in and account messages: one message per case, with the next step

Status: draft
Depends-on: 788, 790, 791, 792
Snapshot: ce3be86d

## Problem Statement
Signing in today gives one message, «משתמש לא נמצא», for three different things: a name that does not exist, a wrong password, and an account that is locked. The lock (5 wrong passwords → 15 minutes) is real on the server (`server/routes/auth.js` `/login`), but the server answers a locked account with `401 Invalid credentials`, and the app (`UserService.login` in `src/app/core/services/user.service.ts`) turns every 401 into `USER_NOT_FOUND`. The app already has an `account_locked` text, but it shows only on a `423`, which the server never sends. The Human hit this on 2026-12-04: five tries, then "user not found" for 15 minutes with no hint of a lock. More cases are vague: an account with no password set (staff added "without email") says "user not found"; no internet and a server fault both say "server error"; a person signed out because the owner removed them, or by "sign out of all devices", or by an expired session lands on the sign-in window with no reason; the per-device rate limit says only "too many tries". Each screen maps the server's codes by itself (the sign-in window, the reset page, the invite page), so a new code shows as "server error".

This plan gives the server one list of exact answer codes (with the details that help: tries left, minutes until the lock ends) and the app one message factory that turns any code into a message, a next step and an optional button. Every sign-in, sign-up, reset, invite and signed-out case then says what happened and what to do. **Human decision 2026-12-04: a wrong name and a wrong password get separate messages** (sign-up already tells whether a name is taken, so hiding it at sign-in protects nothing).

## Goals & Success Criteria
**Primary:** every sign-in and account failure tells the person what happened and the next step, with a button when there is one; a locked account says it is locked and until when.

- [auto] `pnpm run test:server` → exit 0, including the new `server/test/auth-messages.test.js`: an unknown name → `401 { error: 'UNKNOWN_USER' }`; a wrong password → `401 { error: 'WRONG_PASSWORD', triesLeft: 4 }`, then 3, 2, 1; the 5th wrong password → `423 { error: 'ACCOUNT_LOCKED', retryAt: <ms> }` with `retryAt` about 15 minutes ahead; the right password while locked → `423 ACCOUNT_LOCKED` (no sign-in); after `retryAt` the right password signs in and `failedAttempts` is back to 0; a user with no `passwordHash` → `401 NO_PASSWORD_SET`; a removed user's name with the right password → `403 USER_REMOVED`, and locked → `423 ACCOUNT_LOCKED`; the login limiter's 429 body is `{ error: 'RATE_LIMITED' }`; every `error:` code string written in `server/routes/auth.js` is listed in `shared/auth-error-codes.json`; no log line holds a password or a typed name.
- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/utils/auth-messages.util.spec.ts` (every code in `shared/auth-error-codes.json` maps to a message key that exists in `public/assets/data/dictionary.json`; an unknown code maps to the general message; status 0 → `NO_CONNECTION`; 5xx and `DB_UNAVAILABLE` → `SERVER_DOWN`; `WRONG_PASSWORD` with `triesLeft: 1` → the last-try message; `ACCOUNT_LOCKED` gives the minutes left and the clock time from `retryAt`; `RATE_LIMITED` reads the minutes from the `RateLimit-Reset` / `RateLimit` header and falls back to 15), and the updated `src/app/core/components/auth-modal/auth-modal.component.spec.ts` (the message and its button show for unknown name, wrong password, locked, no password, offline; the "sign in instead" button on `USERNAME_TAKEN` switches to sign-in with the name kept; the signed-out reason shows once and is cleared).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Signed out on `/`, open the sign-in window, sign in with the name `no-such-user-870` and any password → the text "לא מצאנו משתמש בשם הזה" is on the page (`e2e/ui/870-1.spec.ts`; the spec never types a wrong password for the QA user, so it cannot lock it).
- [human] Card — locked: sign in with a real name and a wrong password 5 times → tries 1–4 say how many tries are left; the 5th says the account is locked until a clock time, with a «שכחתי סיסמה» button; the right password during the lock still says locked.
- [human] Card — no password: as the owner add a staff member "without email", then sign in with that name → the message says no password is set yet and to ask the business owner for an invite or a reset link.
- [human] Card — offline: in the sign-in window turn the Wi-Fi off and press sign in → "אין חיבור לאינטרנט" with a retry button, not "server error".
- [human] Card — signed out with a reason: sign in on two browsers, press «התנתק מכל המכשירים» in one → when the second one is sent to sign-in (within 15 minutes) its window says it was signed out on all devices; a staff member the owner removes sees that they were removed from the business.
- [human] Card — sign-up: sign up with a name that is taken → the message has a "sign in instead" button that opens sign-in with the name filled; with an email that is taken → the message has a «שכחתי סיסמה» button.
- [human] Card — old links: open a used reset link and a used invite link → each says the link is no longer valid and offers the next step (send a new reset link / ask the owner for a new invite).
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the sign-in window's message buttons)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (check the sign-in window, including the message's button)

## Execution Mode
- Parallel: no with any plan that edits `server/routes/auth.js`, `src/app/core/services/user.service.ts` or the auth modal; yes with the rest (shared files are append-only).
- Concurrent plans: wave 2 (843–856) if this plan runs in that run; shared files are append-only: `public/assets/data/dictionary.json`, `docs/brain/inventory.md`.
- Isolated DB: no — no collection or document shape changes (`failedAttempts` and `lockedUntil` already exist).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/auth-error-codes.json
server/routes/auth.js
server/test/auth-messages.test.js
server/test/auth-business.test.js
server/test/auth-legacy-hash.test.js
server/test/auth-limit-dev.test.js
server/test/auth-signup-business-name.test.js
server/test/auth-terms.test.js
src/app/core/utils/auth-messages.util.ts
src/app/core/utils/auth-messages.util.spec.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/services/password-reset.service.ts
src/app/core/services/password-reset.service.spec.ts
src/app/core/interceptors/auth.interceptor.ts
src/app/core/interceptors/auth.interceptor.spec.ts
src/app/core/components/auth-modal/**
src/app/core/components/auth-modal/auth-modal.component.spec.ts
src/app/pages/reset-password/**
src/app/pages/reset-password/reset-password.page.spec.ts
src/app/pages/join/**
src/app/pages/join/join.page.spec.ts
public/assets/data/dictionary.json
e2e/ui/870-1.spec.ts
docs/brain/inventory.md
server/test/business-team.test.js
docs/brain/component-families.md
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/assistant-run-data.service.spec.ts
src/app/core/services/business.service.spec.ts
src/app/core/services/front-desk-badge.service.spec.ts
src/app/core/services/inbox-badge.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/signed-out-redirect.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/terms.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
docs/workflow-kit/manifest.json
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

- INV-none: preserves — answer codes and texts only; no ownership, tenancy, schema or AI path changes. The lock rule (5 tries, 15 minutes) and the token rules stay as they are.

## Reuse Check

- `auth-messages.util.ts` (turns a server code or an HTTP error into a message key, its values and a next-step action) — family: helpers — rung: 3 — why: one pure function next to the other core utils; replaces the per-screen `if` chains in `auth-modal.component.ts`, `password-reset.service.ts`, `join.page.ts` and `UserService.login`, no second mapping is kept.
- `shared/auth-error-codes.json` (the one list of auth answer codes) — family: helpers — rung: 3 — why: plain data read by the server test and the app spec, the same way `shared/` already holds what both sides read.
- The message with its button inside the sign-in window — family: empty-state — rung: 2 — why: the existing error line of `app-auth-modal` gets an optional button styled like the window's other text buttons; no new component and no new `.c-*` class.

## Adopt Check
- none — why: no package is added.

## Defaults

- hints-in-tooltips — applies — how: any hint on the new message buttons uses `[appTooltip]`.
- house-tooltip — applies — how: no browser `title` on the new buttons.
- loading-and-error-states — applies — how: this plan is the error state of sign-in, sign-up, reset and invite: every failure shows a readable message, and network or server faults offer a retry.
- house-keyboard-focus — applies — how: the message button is a real `<button>` with the shared focus ring; Escape keeps closing the sign-in window as today.
- modal-centered — exception — why: no new popup; the sign-in window is unchanged.
- modal-scrollable — exception — why: no new popup.
- empty-state-on-list — exception — why: no list.
- confirm-destructive-action — exception — why: nothing is deleted.
- unsaved-changes-on-leave — exception — why: no new form.
- disabled-explains-why — exception — why: no new disabled control.
- loader-centered — exception — why: the sign-in window's existing loading state is unchanged.
- one-breakpoint-set — applies — how: no new media query; if one is needed it uses `$break-phone-max`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As someone signing in, I want to know whether the name or the password was wrong, so that I fix the right one.
- As someone who typed a wrong password, I want to see how many tries I have left, so that I stop before I lock myself out.
- As someone locked out, I want to see that I am locked and until what time, with a way to reset my password, so that I do not keep trying and wonder why.
- As a staff member with no password, I want to be told to ask my owner for an invite or a reset link.
- As anyone on a bad connection, I want to know it is my connection, not the app.
- As someone sent back to sign-in, I want to know why (signed out everywhere, removed from the business, session expired).
- As someone signing up with a taken name or email, I want a button that takes me to sign-in or to the password reset.

## Functional Requirements

### Must Have (P0)
- [ ] `shared/auth-error-codes.json`: one list of every code the auth routes answer with — `UNKNOWN_USER`, `WRONG_PASSWORD`, `ACCOUNT_LOCKED`, `NO_PASSWORD_SET`, `RATE_LIMITED`, `USER_REMOVED`, `NO_BUSINESS`, `USERNAME_TAKEN`, `EMAIL_TAKEN`, `INVALID_USERNAME`, `INVALID_EMAIL`, `INVALID_PASSWORD_FORMAT`, `TERMS_NOT_ACCEPTED`, `BUSINESS_NAME_TOO_LONG`, `INVALID_BUSINESS_KIND`, `RESET_LINK_INVALID`, `INVITE_INVALID`, `SESSION_ENDED`, `NO_REFRESH_TOKEN`, `INVALID_REFRESH_TOKEN`, `USER_NOT_FOUND`, `NO_ACCESS`, `INVALID_BODY`, `DB_UNAVAILABLE`, `MISSING_FIELDS` — plus the app-only `NO_CONNECTION` and `SERVER_DOWN`. Keep `USER_NOT_FOUND` only where it is still answered (refresh, accept-terms, switch-business: the account was deleted).
- [ ] `/login` answers, in this order: missing name or password → `400 MISSING_FIELDS`; name unknown and no removed record → `401 UNKNOWN_USER`; locked (`lockedUntil > now`, live or removed record) → `423 { error: 'ACCOUNT_LOCKED', retryAt: lockedUntil }` without checking the password; no `passwordHash` → `401 NO_PASSWORD_SET`; wrong password → count the try as today; when this try locks the account answer `423 ACCOUNT_LOCKED` with `retryAt`, else `401 { error: 'WRONG_PASSWORD', triesLeft: 5 - failedAttempts }`; a removed record with the right password → `403 USER_REMOVED` as today. The 5-try and 15-minute numbers stay; name the constants once (`MAX_FAILED_LOGINS`, `LOCK_MS`) and use them in both the live and the removed path.
- [ ] The login, signup, forgot and reset limiters answer `{ error: 'RATE_LIMITED' }` (their `message` option); the standard `RateLimit` headers stay.
- [ ] `/signup` and `/accept-invite` keep their codes; the "required fields" text answers become `MISSING_FIELDS`. `/refresh` keeps `SESSION_ENDED` (signed out everywhere), `USER_REMOVED` / `NO_BUSINESS` (from `blockedReason`), `INVALID_REFRESH_TOKEN` and `NO_REFRESH_TOKEN` (expired).
- [ ] `authMessageFor(source, context)` in `src/app/core/utils/auth-messages.util.ts`: takes an `HttpErrorResponse` or a code, and the screen (`'sign-in' | 'sign-up' | 'reset' | 'invite' | 'signed-out'`); returns `{ key, params, action? }` where `action` is one of `'forgot-password' | 'sign-in-instead' | 'sign-up' | 'retry' | 'request-new-link'`. Status 0 → `NO_CONNECTION`; status ≥ 500 or `DB_UNAVAILABLE` → `SERVER_DOWN`; an unknown code → the general key. `ACCOUNT_LOCKED` → params `{ time: 'HH:mm', minutes }` from `retryAt`; `RATE_LIMITED` → `{ minutes }` from the `RateLimit-Reset` header (or the `reset=` part of `RateLimit`), else 15. `WRONG_PASSWORD` with `triesLeft === 1` → the last-try key.
- [ ] `UserService.login`, `signup`, `acceptInvite`, `PasswordResetService` and the join and reset pages pass the server's code and details through (a typed error carrying `code`, `triesLeft`, `retryAt`, the rate-limit minutes) instead of collapsing them; every screen shows `authMessageFor(...)`. The long `if` chain in `auth-modal.component.ts` `_onError` is replaced by the factory.
- [ ] The sign-in window's error line shows the message and, when there is an action, one text button: «שכחתי סיסמה» opens the existing forgot-password view; "להתחבר במקום" switches to sign-in keeping the typed name; "להרשמה" switches to sign-up; "לנסות שוב" resubmits.
- [ ] Signed-out reason: when the app signs the person out because a refresh answered `SESSION_ENDED`, `USER_REMOVED`, `NO_BUSINESS`, `INVALID_REFRESH_TOKEN` or `NO_REFRESH_TOKEN` (in `auth.interceptor.ts` / `UserService`), it keeps the reason (`sessionStorage` key `fv_signout_reason`, a code only, nothing personal) and the next sign-in window shows the matching message once, then clears it. A sign-out the person pressed has no reason.
- [ ] The reset page's invalid-link state gets a "שלחו לי קישור חדש" button to the forgot-password view; the join page's invalid state says to ask the business owner for a new invite.

### Should Have (P1)
- [ ] On the join page, a person already signed in sees "את/ה מחובר/ת כ-{name}. כדי להצטרף בשם חדש צריך לצאת קודם" with a sign-out button.

### Nice to Have (P2)
- [ ] A live countdown on the locked message.

## UI/UX Notes
- No new page or popup; the sign-in window's existing error line grows an optional button. RTL, plural-imperative Hebrew (gender-neutral).
- New keys in `public/assets/data/dictionary.json` (prefix `auth_msg_`, append only):
  - `auth_msg_unknown_user` "לא מצאנו משתמש בשם הזה. אולי יש טעות בשם, או שעוד לא נרשמתם?"
  - `auth_msg_wrong_password` "הסיסמה שגויה. נשארו {tries} ניסיונות לפני נעילה ל-15 דקות"
  - `auth_msg_wrong_password_last` "הסיסמה שגויה. עוד ניסיון שגוי אחד והחשבון יינעל ל-15 דקות"
  - `auth_msg_locked` "החשבון נעול אחרי כמה ניסיונות שגויים. אפשר לנסות שוב בשעה {time} (בעוד {minutes} דקות), או לאפס את הסיסמה"
  - `auth_msg_rate_limited` "יותר מדי ניסיונות מהמכשיר הזה. אפשר לנסות שוב בעוד {minutes} דקות"
  - `auth_msg_no_password` "לחשבון הזה עוד לא נקבעה סיסמה. בקשו מבעל העסק לשלוח לכם הזמנה או קישור לאיפוס סיסמה"
  - `auth_msg_no_connection` "אין חיבור לאינטרנט. בדקו את החיבור ונסו שוב"
  - `auth_msg_server_down` "השרת לא זמין כרגע. נסו שוב בעוד דקה"
  - `auth_msg_general` "משהו השתבש. נסו שוב, ואם זה חוזר פנו אלינו"
  - `auth_msg_missing_fields` "צריך למלא שם משתמש וסיסמה"
  - `auth_msg_signed_out_everywhere` "יצאתם מכל המכשירים. התחברו שוב כדי להמשיך"
  - `auth_msg_signed_out_removed` "הוסרתם מהעסק ולכן יצאתם מהחשבון. לשאלות פנו לבעל העסק"
  - `auth_msg_signed_out_no_business` "החשבון כבר לא משויך לעסק. פנו לבעל העסק או אלינו"
  - `auth_msg_signed_out_expired` "פג תוקף ההתחברות. התחברו שוב כדי להמשיך"
  - `auth_msg_reset_link_invalid` "הקישור לאיפוס כבר לא תקף. אפשר לבקש קישור חדש"
  - `auth_msg_invite_invalid` "ההזמנה כבר לא תקפה. בקשו מבעל העסק לשלוח הזמנה חדשה"
  - `auth_msg_join_signed_in` "את/ה מחובר/ת כ-{name}. כדי להצטרף בשם חדש צריך לצאת קודם"
  - buttons: `auth_action_sign_in_instead` "להתחבר במקום", `auth_action_sign_up` "להרשמה", `auth_action_retry` "לנסות שוב", `auth_action_new_link` "שלחו לי קישור חדש"
- Existing keys reused: `forgot_password` («שכחתי סיסמה»), `username_taken`, `email_taken`, `username_invalid_chars`, `email_invalid`, `terms_required`, `business_name_too_long`, `user_removed`, `no_business`. `user_not_found` and `server_error` stay for other screens; the sign-in window stops using `user_not_found`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write down every answer code the sign-in routes can give, in one shared list — new `shared/auth-error-codes.json` (code → short English note), as under Functional Requirements — `shared/auth-error-codes.json`.
- [x] A2: Make the server say exactly why a sign-in failed, with tries left and the lock end time — `/login` order and codes, `MAX_FAILED_LOGINS` / `LOCK_MS` constants for both paths, limiter messages `RATE_LIMITED`, `MISSING_FIELDS` for the required-field answers; existing auth tests updated where they asserted `Invalid credentials` or `USER_NOT_FOUND` from `/login` — `server/routes/auth.js`, `server/test/auth-business.test.js`, `server/test/auth-legacy-hash.test.js`, `server/test/auth-limit-dev.test.js`, `server/test/auth-signup-business-name.test.js`, `server/test/auth-terms.test.js`. Another server test outside this list that asserts the old `/login` codes → escalate with `approved: <path>`.
- [x] A3: Prove every sign-in case with server tests, and that no code is missing from the shared list — new test with every case of the first Done-when item; the list check reads `auth.js` and finds each `error: '<CODE>'` — `server/test/auth-messages.test.js`.
- [x] A4: Build the one message factory the app uses for every account error — `authMessageFor` with the rules under Functional Requirements, and its spec (every code in the shared list has an existing dictionary key) — `src/app/core/utils/auth-messages.util.ts`, `src/app/core/utils/auth-messages.util.spec.ts`.
- [x] A5: Pass the server's code and details through the account services instead of collapsing them — `login`, `signup`, `acceptInvite` and the password-reset calls throw a typed error with `code`, `triesLeft`, `retryAt` and the rate-limit minutes; specs updated — `src/app/core/services/user.service.ts`, `src/app/core/services/user.service.spec.ts`, `src/app/core/services/password-reset.service.ts`, `src/app/core/services/password-reset.service.spec.ts`.
- [x] A6: Show the right message and its button in the sign-in window — `_onError` uses the factory; the error line renders the message and the optional action button; actions wired (forgot password, sign in instead with the name kept, sign up, retry); spec covers the cases of the second Done-when item — `src/app/core/components/auth-modal/**`.
- [x] A7: Tell people why they were signed out — keep the reason code in `sessionStorage` `fv_signout_reason` when a refresh signs them out; the sign-in window shows it once and clears it; spec covers each reason and that a pressed sign-out leaves none — `src/app/core/interceptors/auth.interceptor.ts`, `src/app/core/interceptors/auth.interceptor.spec.ts`, `src/app/core/services/user.service.ts`, `src/app/core/components/auth-modal/**`.
- [x] A8: Give old reset and invite links a clear next step — the reset page's invalid state gets the new-link button; the join page's invalid state uses the invite message; P1: the signed-in notice on the join page — `src/app/pages/reset-password/**`, `src/app/pages/join/**`.
- [x] A9: Add the Hebrew texts, the browser check and the inventory line — append the keys under UI/UX Notes; the `[ui]` spec (unknown name only, never the QA user's password); one line for `auth-messages.util.ts` in the inventory — `public/assets/data/dictionary.json`, `e2e/ui/870-1.spec.ts`, `docs/brain/inventory.md`.

## Technical Considerations
- Dependencies: plans 788 (salted hashes), 790 (password reset screens), 791 (invites, `/accept-invite`, `logout-all` route) and 792 (sign out of all devices button) — all on the pilot branches; build on whatever they merged.
- New files: `shared/auth-error-codes.json`, `server/test/auth-messages.test.js`, `src/app/core/utils/auth-messages.util.ts` (+ spec), `e2e/ui/870-1.spec.ts`.
- If the app's TypeScript setup cannot import `shared/auth-error-codes.json` in the spec, read it with the same approach other specs use for shared data and say so in the build report; do not keep a second copy of the list.
- Model changes: none.
- Backend / API: `/api/v1/auth/login` answer codes change (401 `UNKNOWN_USER` / `WRONG_PASSWORD` / `NO_PASSWORD_SET`, 423 `ACCOUNT_LOCKED`, 400 `MISSING_FIELDS`); limiter bodies become `RATE_LIMITED`. The only client is this app, changed in the same plan.
- Security surface: auth. Human decision 2026-12-04: a wrong name and a wrong password are told apart (name existence is already visible at sign-up through `USERNAME_TAKEN`). The lock stays per account (5 tries, 15 minutes) and the per-device limiter stays; a locked account is refused even with the right password; `retryAt` reveals only the lock end. No password, hash or typed name in logs or in `sessionStorage`; the signed-out reason is a code only.
- Project checks: reuse check done; dictionary append-only; every written test file is in the scope block; no `.claude/` path in scope; no new package.

## Out of Scope
- Changing the lock numbers (5 tries, 15 minutes) or the limiter budgets.
- An email to the owner when an account is locked.
- A "remember me" or a longer session.
- Telling an expired reset link from a used one (the server stores one state).
- Any change to the platform-admin dialogs.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness (added 2026-12-04 after the Human was locked out of the QA account and saw "user not found"). Decisions: Human 2026-12-04 — separate messages for a wrong name and a wrong password.
- Builds on the pilot chain after run 1c (`orch/pilot-w2cat` or later), where plans 788–792 are merged.
- behaviour: a locked account is refused without checking the password, and the answer says until when; the right password during the lock does not sign in.
- behaviour: the signed-out reason survives one reload (`sessionStorage`) and shows once.
- behaviour: `USER_NOT_FOUND` stays only for routes where the signed-in account was deleted (refresh, accept-terms, switch-business).

### Build notes (builder, round 0)
- build → exit 0; lint → exit 0 (74 existing warnings); `pnpm run test:ci` → 4258 pass, 1 fail: `SupplierPickerComponent … list edge within 12 px (plan 811)` — passes alone (`ng test --include` 20/20), unrelated to this plan.
- `node --test`-style server run: `npx vitest run test/auth-messages.test.js test/auth-business.test.js test/auth-legacy-hash.test.js test/auth-limit-dev.test.js` → pass. `test/business-team.test.js` (outside scope) fails 1 test: «a removed name locks after 5 wrong passwords» still asserts `401` for the 5th wrong try and for the locked right password; the plan's rules now answer `423 ACCOUNT_LOCKED`. Needs `approved: server/test/business-team.test.js`.
- `kit-checks` → `reuse-registry-missing-piece`: `docs/brain/component-families.md` needs one line each under `### helpers` for `auth-messages.util.ts` and `shared/auth-error-codes.json` (the plan's Reuse Check names them). Outside scope: needs `approved: docs/brain/component-families.md`.
- `INVENTORY: stale` cleared by `node scripts/inventory.mjs` (generated file; no manual line).
- Shared list: `INVITE_EXPIRED` (the join preview's 410) and the app's `BUSINESS_NAME_REQUIRED` mapping were added so every code a screen can meet has a message.
- The spec imports `shared/auth-error-codes.json` and `dictionary.json` directly (moduleResolution `bundler`); no second copy of the list.
- behaviour: the reset page's "send me a new link" opens the sign-in window on its forgot view through a small signal `forgotRequested_` in `auth-modal/forgot-request.ts` (`AuthModalService` is outside scope) — reverse: delete that file and open the plain sign-in window.
- behaviour: an unknown name on a removed record with no password answers `UNKNOWN_USER` — reverse: answer `NO_PASSWORD_SET`.
