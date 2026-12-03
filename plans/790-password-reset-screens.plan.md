# Plan 790 — Forgot-password and set-new-password screens

Status: draft
Depends-on: 789
Snapshot: 10f1788c

## Problem Statement

Plan 789 adds the server side of password reset (emailed link, set the new password from it) but nothing in the app calls it. This plan adds the two self-service screens: a "forgot password" link and request form on the login screen, and the page where the emailed link lets the owner choose a new password. The owner's reset of a staff member's password and the platform admin's "send reset link" button are plan 801.

Passwords are hashed in the browser exactly as sign-up does: `hashPassword(plain)` in `src/app/core/utils/auth-crypto.ts` returns `saltHex(32 hex):hashHex(64 hex)`; sign-up (`user.service.ts` `signup`) sends that string and the server stores it as it is. The reset page sends the same string.

## Goals & Success Criteria

**Primary:** an owner who forgot the password gets back in alone from the login screen, in under five minutes.

- [auto] `pnpm run test:ci` → exit 0, including the new specs of the reset page, the auth modal forgot form and the password reset service.
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/790-1.spec.ts`: signed out, open `/reset-password#token=not-a-real-token`, type a valid new password in both fields, press "שמור סיסמה" → the text "הקישור אינו תקף או שפג תוקפו" shows.
- [human] Real email end to end, once the Human has done plan 789's Brevo setup (account, verified sender, `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM`, `PUBLIC_BASE_URL`): press "שכחתי סיסמה" on the login screen with the owner's real address; a Hebrew email arrives within a minute; its link opens the new-password page; a new password is accepted; the old password is refused; opening the same link again says the link is invalid; a second browser that was signed in is signed out within 15 minutes.
- [human] Look and fit: the "שכחתי סיסמה" link, the request form and the reset page read right-to-left and fit a phone width (360px) with no sideways scrolling.

## Execution Mode
- Parallel: yes — shares files with open plans, listed under Technical Considerations; all of their edits are additive.
- Concurrent plans: none share a code file; sibling 801 shares only append-only files
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/password-reset.service.ts
src/app/core/services/password-reset.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/core/components/auth-modal/**
src/app/pages/reset-password/**
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
public/assets/data/dictionary.json
e2e/ui/790-1.spec.ts
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
src/app/core/components/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — screens only call the public routes of plan 789; no server file, schema, tenancy rule or AI call is touched.

## Reuse Check

- `src/app/core/services/password-reset.service.ts` — family: http — rung: 3 — why: the two public calls (request a link, set the new password) built on `API.auth(...)` like `UserService`; kept out of `UserService` so that large service does not grow.
- `src/app/pages/reset-password/` page — family: form-field — rung: 1 — why: uses `app-form-field`, `.c-input`, `.c-btn-primary`, `.c-form-actions`; no new shared piece; the page carries its own new class `.reset-page` (title, form column, password eye) because no page frame fits a bare one-form page.
- `.reset-page` — new class in `src/app/pages/reset-password/reset-password.page.scss` — family: page-entry-loading — rung: 3 — why: a bare one-form page frame (title, form column, password eye); no existing page frame fits.
- Forgot-password form inside the auth modal — family: modal-shell — rung: 1 — why: swaps the body of the existing modal; no new modal.

## Adopt Check

- none — why: no npm package is added.

## Defaults

- unsaved-changes-on-leave — exception — why: the forgot-password form and the set-new-password page hold one throw-away value each; leaving loses nothing worth asking about.
- disabled-explains-why — exception — why: the only disabled control is the send or save button while its own request is running; invalid input shows a field error instead of a disabled button.
- one-breakpoint-set — exception — why: both screens are one column at every width and add no media query.
- house-keyboard-focus — exception — why: the fields and buttons use the global focus ring; no custom focus style is written.
- loading-and-error-states — exception — why: the reset page loads no data; its one request shows a saving state and a readable error under the form.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `hashPassword` in `src/app/core/utils/auth-crypto.ts`, `AuthModalService.open`, `validatePassword` and `validateEmail` in `auth-validation.util.ts`, the routes `forgot-password` and `reset-password` of plan 789.

## User Stories
- As a chef who owns a kitchen, I want to press "forgot password" on the login screen and get a link by email so that I can get back in without calling anyone.
- As a chef, I want the link to open a page where I choose a new password so that I am signed in again the same minute.

## Functional Requirements

### Must Have (P0)
- [ ] "שכחתי סיסמה" link on the sign-in tab and its request form in the auth modal.
- [ ] A bare `/reset-password` page that takes the token from the address fragment and sets the new password.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-form — reset-password page (a bare page, route `data: { bare: true }` like `book/:slug`): title, two password fields (`app-form-field`, show/hide eye like the auth modal), one `.c-form-actions` row with one primary save button. No cancel: a "חזרה להתחברות" text link under the form opens the auth modal.
- Page recipe: none — forgot-password form: not a page; it replaces the body of the existing auth modal (an email field, a "שלח קישור" primary button, a "חזרה להתחברות" ghost button).
- Login screen: under the password field in sign-in mode only, a text link "שכחתי סיסמה" opens the forgot form. Sign-up mode is unchanged.
- After sending the forgot form (any email, known or not) the modal body shows one fixed message and no field error about the email: "אם הכתובת רשומה אצלנו, נשלח אליה קישור לאיפוס הסיסמה. הקישור תקף לשעה."
- Phone: one column; the reset page and the forgot form fit 360px wide. RTL; logical CSS properties only.
- Dictionary keys to append to `public/assets/data/dictionary.json` (the builder first greps each and reuses an existing key; existing and reused: `email`, `password`, `confirm_password`, `cancel`, `save`, `saving`, `show_password`, `hide_password`, `server_error`, `rate_limited`, `password_too_short`, `password_needs_letter_and_number`, `passwords_do_not_match`, `password_required`, `email_invalid`, `email_required`):
  - `forgot_password` — "שכחתי סיסמה"
  - `forgot_password_intro` — "נשלח קישור לאיפוס הסיסמה לכתובת האימייל שנרשמה בהרשמה"
  - `forgot_password_send` — "שלח קישור"
  - `forgot_password_sent` — "אם הכתובת רשומה אצלנו, נשלח אליה קישור לאיפוס הסיסמה. הקישור תקף לשעה."
  - `back_to_sign_in` — "חזרה להתחברות"
  - `reset_password_title` — "בחירת סיסמה חדשה"
  - `new_password` — "סיסמה חדשה"
  - `reset_password_save` — "שמור סיסמה"
  - `reset_password_done` — "הסיסמה עודכנה. אפשר להתחבר עם הסיסמה החדשה."
  - `reset_link_invalid` — "הקישור אינו תקף או שפג תוקפו"

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: One browser service for the two public reset calls — `PasswordResetService` (`providedIn: 'root'`, `inject(HttpClient)`) with `requestLink(email): Promise<void>` (`POST API.auth('forgot-password')`; resolves for any 200; a 429 or a network failure rejects with `Error('RATE_LIMITED')` or `Error('SERVER_ERROR')`) and `setNewPassword(token, plain): Promise<void>` (hashes with `hashPassword` from `src/app/core/utils/auth-crypto.ts`, the same `saltHex:hashHex` string sign-up sends, then `POST API.auth('reset-password')` with `{ token, password }`; `400 RESET_LINK_INVALID` → `Error('RESET_LINK_INVALID')`, other 400 → `Error('INVALID_PASSWORD_FORMAT')`, 429 → `Error('RATE_LIMITED')`, else `Error('SERVER_ERROR')`). Spec beside it. — `src/app/core/services/password-reset.service.ts`, `src/app/core/services/password-reset.service.spec.ts`, `src/app/core/services/breadcrumbs.md`.
- [x] A2: Add "forgot password" to the login screen so a locked-out owner can ask for the link — in the auth modal, sign-in mode only, a text link "שכחתי סיסמה" under the password field switches a new `isForgot_` signal on; the modal body then shows an intro line, one email field (validated with `validateEmail`; an invalid one shows the existing `email_invalid` / `email_required` field error and sends nothing), "שלח קישור" and "חזרה להתחברות"; on send the button shows `saving`, then the body shows `forgot_password_sent` whatever the email was; a 429 shows `rate_limited`, any other failure `server_error`; "חזרה להתחברות" and switching to the sign-up tab reset the signal; Escape and the close button behave as today; the email field is focused on open. No icon is added. Extend the existing auth-modal spec. — `src/app/core/components/auth-modal/auth-modal.component.ts`, `.html`, `.scss`, `.spec.ts`.
- [x] A3: A page where the emailed link lets the owner choose a new password — `src/app/pages/reset-password/reset-password.page.ts|html|scss|spec.ts`, standalone, OnPush, route `reset-password` appended to `src/app/app.routes.ts` with `data: { bare: true }` and no guard (a signed-out user must reach it). On open it reads the token from `window.location.hash` (`#token=...`, via `inject(DOCUMENT)`), removes the hash from the address bar with `history.replaceState`, and with no token shows `reset_link_invalid` and a "חזרה להתחברות" button. Two password fields (`new_password`, `confirm_password`, eye toggles as in the auth modal), checked with `validatePassword(password, '', '')` and a match check before sending (field errors from the existing keys; nothing is sent when invalid); "שמור סיסמה" shows a saving state; on success the page shows `reset_password_done` and a primary "התחברות" button that opens the auth modal in sign-in mode (`AuthModalService.open('sign-in')`); `RESET_LINK_INVALID` shows `reset_link_invalid` with the back button; `RATE_LIMITED` / `SERVER_ERROR` show their keys under the form and keep the typed password. — `src/app/pages/reset-password/**`, `src/app/app.routes.ts`, `src/app/pages/breadcrumbs.md`.
- [x] A4: Add the new words and the browser check — append the dictionary keys listed under UI/UX Notes to `public/assets/data/dictionary.json` (reuse an existing key when one has the same text); write `e2e/ui/790-1.spec.ts` for the `[ui]` item. — `public/assets/data/dictionary.json`, `e2e/ui/790-1.spec.ts`.

## Technical Considerations
- Dependencies: plan 789 (`forgot-password`, `reset-password`, and the `SESSION_ENDED` refresh answer, which the existing 401-on-refresh handling turns into a sign-out; plan 784 keeps that).
- New files needed: `password-reset.service.ts` (+ spec), `src/app/pages/reset-password/` (page ts, html, scss, spec), `e2e/ui/790-1.spec.ts`.
- Model changes: none.
- Backend / API: none (calls the routes of plan 789).
- Auth and validation: the reset page is public; the new password is validated in the browser with `validatePassword` before it is hashed and sent (the server only checks the hash shape, as for sign-up).
- Security surface: the token is read from the address fragment and removed from the address bar at once; it is never written to the console, local storage or any log call; the plain password never leaves the browser (`hashPassword` first).
- Data / migration: none.
- Project checks: Reuse Check done above; page recipe stated under UI/UX Notes; dictionary keys named; `src/app/core/services/breadcrumbs.md` and `src/app/pages/breadcrumbs.md` in scope; `[ui]` spec in `e2e/ui/**`; log-query and build items present. Sibling plan 801 shares only append-only files (`dictionary.json`); sibling 789 shares none; plan 784 touches `user.service.ts` and the interceptor, not these files.

## Out of Scope
- The server side (mail service, routes, session revocation): plan 789.
- The owner's staff password reset and the platform admin's "send reset link": plan 801.
- Staff invitation by email: plan 791.
- Follow-up: a signed-in "change my password" screen; editing an owner's email.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-03. Decisions: Human 2026-12-02.
- Build: build, lint (0 errors), test:ci (4083 pass), kit-manifest-check ok.
- [ui] 790-1: written, not run.
- scope: approved (790-1): docs/brain/component-families.md and core/components/breadcrumbs.md updated; pending-changes-routes.spec and assistant-settings spec needed no change.
