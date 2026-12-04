# Plan 873 — Account screens follow-up: one message for a wrong name or password, invite in a proper popup, styled reset and join pages

Status: draft
Depends-on: 870, 871
Snapshot: 5aab2341

## Problem Statement
The Human checked plans 870 and 871 on 2026-12-04 (`orch/pilot-auth` on slot 3) and asked for three changes:

- **A wrong name and a wrong password must look the same (cards 52–53).** The Human reversed the 2026-12-04 morning decision: an attacker must not learn whether a name exists. Plan 870 answers `401 UNKNOWN_USER` for an unknown name, `401 WRONG_PASSWORD` with `triesLeft` for a known name, and `401 NO_PASSWORD_SET` for an account with no password (`server/routes/auth.js` `/login`). Each one tells a stranger whether the name exists. Only a known name can be locked (`423 ACCOUNT_LOCKED`), so five tries also tell. And the server checks a password hash only for a known name, so the answer time tells too.
- **The invite and "add without email" forms are not built like the app's popups (card ㊵).** In Settings → team, «הזמן באימייל» opens an inline panel (`team-form c-glass-panel` in `team-tab.component.html`) that stretches over the whole list width. It ignores the app's popup rules (centred, the shared modal shell, the size steps per screen width), and its field, hint and buttons are laid out differently from the other popups.
- **The public reset-password and join pages look unfinished.** `/reset-password` and `/join/:token` are opened from email links by people who are not signed in, so they are the first thing a new staff member sees. The reset page is a bare title, a pink line and two buttons on an empty background, with no logo and no card. The join page at phone width is a card glued to the screen edges, with no side gutter. Its «חזרה ללוח הבקרה» button is underlined and sends a signed-out person to a dashboard they cannot open. Anyone can open these routes with any token: a wrong or used token shows the "link no longer valid" state, which is correct and safe because the token is the secret. But the page must look like the app's sign-in window.

## Goals & Success Criteria
**Primary:** sign-in failures never reveal whether a name exists; the invite and add forms are real popups like the others; the reset and join pages look like the sign-in window at every width.

- [auto] `pnpm run test:server` → exit 0, including the updated `server/test/auth-messages.test.js`: an unknown name, a wrong password and an account with no password all answer `401 { error: 'INVALID_CREDENTIALS' }` with the same body and no `triesLeft`; an unknown name locks after 5 tries in 15 minutes exactly like a known one (`423 ACCOUNT_LOCKED` with `retryAt`), and is free again after the lock; the right password during a lock → 423; a removed user's name with the right password → `403 USER_REMOVED` (unchanged: the password proved the person); the unknown-name path runs one password-hash check against a fixed dummy hash, so it takes about as long as a wrong password (the test checks the dummy verify is called, not the clock); the codes list `shared/auth-error-codes.json` has `INVALID_CREDENTIALS` and no longer has `UNKNOWN_USER`, `WRONG_PASSWORD`, `NO_PASSWORD_SET`.
- [auto] `pnpm run test:ci` → exit 0, including the updated `src/app/core/utils/auth-messages.util.spec.ts` (`INVALID_CREDENTIALS` → one message with the «שכחתי סיסמה» action; no tries text) and `src/app/core/components/auth-modal/auth-modal.component.spec.ts`, `src/app/pages/settings/components/team-tab/team-tab.component.spec.ts` (the invite and add buttons open popups through the modal service; cancel and Escape close them; the copy-link and email-not-sent behaviour of plan 871 still works from the popup), `src/app/pages/reset-password/reset-password.page.spec.ts` and `src/app/pages/join/join.page.spec.ts` (signed out, the invalid state's button goes to sign-in, not the dashboard).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Signed out on `/`, sign in with the name `no-such-user-873` and any password → the text "שם המשתמש או הסיסמה שגויים" is on the page (`e2e/ui/873-1.spec.ts`, which replaces `e2e/ui/870-1.spec.ts`; it never types a wrong password for the QA user).
- [ui] Open `/reset-password?token=not-a-real-token` signed out → the text "הקישור לאיפוס כבר לא תקף" and the element `[data-testid="auth-card"]` are on the page (`e2e/ui/873-2.spec.ts`).
- [human] Card — same message: sign in with an unknown name, then with a real name and a wrong password, then with «Guest Admin» → all three show the same message, with no tries count; five wrong tries on either a real or an unknown name show the lock message.
- [human] Card — invite popup: Settings → team → «הזמן באימייל» → a centred popup like the app's other popups (title, the email field, the hint as a tooltip, «שלח הזמנה» and «ביטול»), at desktop, tablet and phone width; the same for «הוסף בלי אימייל».
- [human] Card — reset page: open `/reset-password?token=not-a-real-token` signed out at desktop and phone width → a centred card with the foodCo logo, the title, the message and the buttons, like the sign-in window; with a 16px gutter on a phone.
- [human] Card — join page: open `/join/not-a-real-token` signed out → the same card; its button says «להתחברות» and opens sign-in; nothing is underlined.
- [human] Card — the welcome page: invite an email from Settings → team, copy the link, open it in a private window at desktop and phone width → a welcome page in the app's design: the foodCo brand, «ברוכים הבאים ל…» with the business name, who invited you, a few lines on what you will do here, and the join form styled like the app's popups; it looks like a page you would be glad to receive.
- [human] Card — locked is said out loud: five wrong passwords → the sixth try shows «החשבון נעול…» with a clock time, not the wrong-name-or-password message.
- [human] a popup · open it at every screen size · it opens in the middle of the screen, never slides up from the bottom (check the invite popup on `/settings?tab=team`)
- [human] a popup with long content · open it on a short screen · the title and buttons stay visible and only the content scrolls (check the add-without-email popup on `/settings?tab=team` at phone width)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the email field's hint in the invite popup)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (check the invite popup)

## Execution Mode
- Parallel: no with plans that edit `server/routes/auth.js`, the auth modal or the team tab; yes with the rest.
- Concurrent plans: none planned (runs after 872 on `orch/pilot-auth`).
- Isolated DB: no.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/auth-error-codes.json
server/routes/auth.js
server/services/login-throttle.js
server/test/auth-messages.test.js
server/test/business-team.test.js
server/test/auth-business.test.js
server/test/auth-legacy-hash.test.js
server/breadcrumbs.md
src/app/core/utils/auth-messages.util.ts
src/app/core/utils/auth-messages.util.spec.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/components/auth-modal/**
src/app/core/components/auth-modal/auth-modal.component.spec.ts
src/app/shared/auth-card/**
src/app/pages/reset-password/**
src/app/pages/reset-password/reset-password.page.spec.ts
src/app/pages/join/**
src/app/pages/join/join.page.spec.ts
src/app/pages/settings/components/team-tab/**
src/app/pages/settings/components/team-tab/team-tab.component.spec.ts
src/app/pages/settings/components/team-invite-modal/**
src/app/pages/settings/components/team-add-modal/**
e2e/ui/870-1.spec.ts
e2e/ui/873-1.spec.ts
e2e/ui/873-2.spec.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
src/app/shared/breadcrumbs.md
src/app/pages/breadcrumbs.md
server/test/team-invites.test.js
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

- INV-1: preserves — `server/services/**` gains only a login throttle; no ownership or money rule changes.
- INV-2: preserves — no query changes its business scope; the throttle is keyed by the typed name only.

## Reuse Check

- The invite and add popups (components team-invite-modal and team-add-modal; their field stack is the engine class .c-modal-fields in src/styles.scss) — family: modal-shell — rung: 2 — why: `app-modal-shell` (`src/app/shared/modal-shell/`) as the other popups use it, opened through the app's modal service; the fields are `app-form-field` with `[appTooltip]` hints. The inline `team-form` panel is removed.
- `AuthCardComponent` (the centred card with the logo for the public account pages) (classes .auth-card-page, .auth-card, .auth-card__error; the welcome layout of /join is .join-page, .join-page__grid) — family: auth-card — rung: 3 — why: takes the brand block and the card look the sign-in window already has (`auth-brand` in `auth-modal.component.html`) into one small shared piece that the sign-in window, `/reset-password` and `/join` all use; no second copy of the look. If the auth modal cannot use it without a large change, the two public pages use it and the modal keeps its markup (say so in the build report).
- `login-throttle.js` (failed-try counter for names that do not exist) — family: server-auth — rung: 4 — why: unknown names have no user document to hold `failedAttempts`; an in-process map keyed by the normalised name, with the same 5-tries / 15-minute rule, makes them behave like known names. Nothing existing counts tries for unknown names.

## Adopt Check
- none — why: no package is added.

## Defaults

- modal-centered — applies — how: the invite and add popups open through `app-modal-shell` in the middle of the screen at every width.
- modal-scrollable — applies — how: `app-modal-shell` keeps the title and buttons in view and scrolls the body.
- hints-in-tooltips — applies — how: the email and name field hints are `[appTooltip]` on the field, not text on the popup.
- house-tooltip — applies — how: no browser `title`.
- house-keyboard-focus — applies — how: the shared focus ring; Escape closes the popup and focus goes back to the button that opened it (the modal shell's behaviour).
- one-breakpoint-set — applies — how: the auth card uses `$break-phone-max` only; 16px side gutter on a phone.
- loading-and-error-states — applies — how: the reset and join pages keep their loading and invalid-link states, now inside the card.
- unsaved-changes-on-leave — applies — how: closing the invite or add popup with a typed value asks first, as the other popups do.
- disabled-explains-why — applies — how: the popup's send button, when disabled, explains why with `[appDisabledWhy]`.
- confirm-destructive-action — exception — why: nothing new is deleted.
- empty-state-on-list — exception — why: no new list.
- loader-centered — applies — how: the join and reset pages' loader sits in the middle of the card.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As the business owner, I do not want a stranger to learn which user names exist in my business by trying to sign in.
- As an owner, I want the invite and add forms to open like every other popup in the app.
- As a new staff member opening an invite or reset link, I want a page that looks like the app, not a bare screen.

## Functional Requirements

### Must Have (P0)
- [ ] `/login`: an unknown name, a wrong password and a missing password all answer `401 { error: 'INVALID_CREDENTIALS' }`, the same body, no `triesLeft`. The unknown-name path calls `verifyPbkdf2(password, DUMMY_HASH)` once (a fixed hash made at start-up) so its time matches a wrong password.
- [ ] Unknown names are throttled like known ones: `login-throttle.js` keeps `{ failedAttempts, lockedUntil }` per normalised name (trimmed, lower case) in memory for 15 minutes (`MAX_FAILED_LOGINS`, `LOCK_MS` from plan 870), capped at 10,000 names (the oldest drop); after 5 failures in the window the answer is `423 ACCOUNT_LOCKED` with `retryAt`, the same as a known name. Known names keep using the user document.
- [ ] `shared/auth-error-codes.json`: add `INVALID_CREDENTIALS`, remove `UNKNOWN_USER`, `WRONG_PASSWORD`, `NO_PASSWORD_SET`; the server test still checks every code in `auth.js` is in the list.
- [ ] `authMessageFor`: `INVALID_CREDENTIALS` → «שם המשתמש או הסיסמה שגויים. אחרי 5 ניסיונות שגויים הכניסה תינעל ל-15 דקות» with the «שכחתי סיסמה» action; the unknown-user, wrong-password, last-try and no-password keys are no longer used (leave the dictionary keys in place).
- [ ] Settings → team: «הזמן באימייל» and «הוסף בלי אימייל» open popups through `app-modal-shell` (title, the form, «ביטול» and the main button in the shell's footer), centred, with the shell's size; the inline `team-form` panels are removed. Plan 871's copy-link button and email-not-sent toast keep working (after sending, the popup closes and the toast and the row's copy button show as today).
- [ ] `AuthCardComponent` in `src/app/shared/auth-card/`: a centred card (max width as the sign-in window, 16px gutter on a phone, vertically centred on tall screens) with the foodCo brand block, a title slot and a content slot. `/reset-password` and `/join/:token` render every state inside it (loading, form, invalid link, done).
- [ ] The join page is a welcome page, because it is the first screen an invited person ever sees (Human 2026-12-04: "it has to be representative"). Valid link: inside the card, the foodCo brand, a large greeting «ברוכים הבאים ל{business}», a line «{owner} הזמין/ה אותך להצטרף לצוות ב-FoodVibe», two or three short lines on what they will do here (recipes, prep and stock of the kitchen, in the app's own words from the dictionary), then the form (user name, password, terms) with the main button «הצטרפות לצוות». Desktop: the card is wider (two columns: greeting on one side, form on the other); phone: one column, greeting first. Same colours, type sizes, fields (`app-form-field`) and buttons as the app's popups and the sign-in window.
- [ ] The lock is never silent: when an account (or a typed name) is locked, the sign-in window shows its own message «החשבון נעול אחרי 5 ניסיונות שגויים. אפשר לנסות שוב בשעה {time} (בעוד {minutes} דקות), או לאפס סיסמה» with the «שכחתי סיסמה» button — never the wrong-name-or-password message. The general message also warns before it happens ("after 5 wrong tries sign-in is locked for 15 minutes").
- [ ] The join page's invalid-link and done states: signed out, the button is «להתחברות» and opens the sign-in window; signed in, it is «חזרה ללוח הבקרה». Buttons use `.c-btn-primary` / `.c-btn-ghost` (no underline).
- [ ] The invalid-link message on both pages uses the app's error look (the `alert-triangle` icon and the message), not a pink text strip.

### Should Have (P1)
- [ ] The sign-in window uses `AuthCardComponent` for its brand block, so the three look the same by construction.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- RTL; the card is centred with the page background of the sign-in screen.
- Welcome page keys (append only): `join_welcome_title` "ברוכים הבאים ל{business}", `join_welcome_invited_by` "{owner} הזמין/ה אותך להצטרף לצוות ב-FoodVibe", `join_welcome_line_1` "המתכונים, ההכנות והמלאי של המטבח — במקום אחד", `join_welcome_line_2` "רואים מה צריך להכין היום ומסמנים כשזה מוכן", `join_welcome_line_3` "עובד גם בטלפון, גם כשהקליטה חלשה", `join_submit` "הצטרפות לצוות". The invite preview answer (`GET /auth/invite/:token`) already gives the business name; add the inviting owner's display name to it if missing (server/routes/auth.js, in scope).
- New keys (append only): `auth_msg_invalid_credentials` "שם המשתמש או הסיסמה שגויים. אחרי 5 ניסיונות שגויים הכניסה תינעל ל-15 דקות", `auth_action_sign_in` "להתחברות", `team_invite_modal_title` "הזמנה לצוות באימייל", `team_add_modal_title` "הוספת איש צוות בלי אימייל". Existing keys reused: `forgot_password`, `team_invite_send`, `cancel`, the existing field labels and hints.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make every failed sign-in look the same, with the same lock for unknown names — one `INVALID_CREDENTIALS` answer, the dummy hash check, the unknown-name throttle, the codes list — `server/routes/auth.js`, `server/services/login-throttle.js`, `shared/auth-error-codes.json`, `server/breadcrumbs.md`.
- [x] A2: Prove the same-answer rule with server tests — every case of the first Done-when item; older tests updated only where they asserted the codes of plan 870 — `server/test/auth-messages.test.js`, `server/test/business-team.test.js`, `server/test/auth-business.test.js`, `server/test/auth-legacy-hash.test.js`.
- [x] A3: Show one sign-in message for a wrong name or password — the factory rule and the window; specs; the `[ui]` spec 873-1 replaces 870-1 — `src/app/core/utils/auth-messages.util.ts`, `src/app/core/utils/auth-messages.util.spec.ts`, `src/app/core/services/user.service.ts`, `src/app/core/services/user.service.spec.ts`, `src/app/core/components/auth-modal/**`, `e2e/ui/870-1.spec.ts`, `e2e/ui/873-1.spec.ts`.
- [x] A4: Open the invite and add-without-email forms as real popups — two small modal components on `app-modal-shell`, the team tab opens them through the modal service, the inline panels removed; specs — `src/app/pages/settings/components/team-invite-modal/**`, `src/app/pages/settings/components/team-add-modal/**`, `src/app/pages/settings/components/team-tab/**`.
- [x] A5: Give the reset and join pages the sign-in window's card — `AuthCardComponent`, both pages' states inside it, the join page's button by sign-in state, the error look; the `[ui]` spec 873-2 — `src/app/shared/auth-card/**`, `src/app/pages/reset-password/**`, `src/app/pages/join/**`, `e2e/ui/873-2.spec.ts`.
- [x] A6: Add the Hebrew texts, the registry and the folder maps — keys under UI/UX Notes; `AuthCardComponent` and the two modals in the component registry and inventory; folder map lines — `public/assets/data/dictionary.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md`, `src/app/shared/breadcrumbs.md`, `src/app/pages/breadcrumbs.md`.

## Technical Considerations
- Dependencies: plans 870 (codes, factory, lock constants) and 871 (copy-link, toasts).
- Security surface: auth. Human decision 2026-12-04 (afternoon, reversing the morning one): a wrong name and a wrong password are not told apart. The same body, the same lock behaviour and a dummy hash check close the three ways to tell. Sign-up still says a name is taken (it must, to let a person pick another name); that is the one place a name's existence shows, behind the sign-up limiter (5 an hour per device).
- The throttle is in memory: a server restart forgets unknown-name counts (known names keep theirs in the database). Acceptable for one server process.
- Project checks: reuse check done; dictionary append-only; every written test file is in the scope block; no `.claude/` path in scope; no new package.

## Out of Scope
- Hiding a taken name at sign-up.
- A CAPTCHA.
- Styling other public pages (the public request form, the booking page).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness, account follow-up. Source: the Human's card results 2026-12-04 afternoon (㊵, 52–53, the reset and join pages). Decisions: Human 2026-12-04 — one message for a wrong name or password (reverses the morning's separate-messages decision).
- Builds on `orch/pilot-auth` after 872.
- behaviour: an unknown name is locked after 5 tries just like a real one, so the lock does not reveal a name either.
- behaviour: the join page's button depends on whether the person is signed in.
- Evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); `pnpm run test:ci` → exit 0 (4287 specs); focused server tests `auth-messages`, `business-team`, `auth-business`, `auth-legacy-hash` → 43 passed; kit-manifest-check → ok; kit-checks → ok (6 checks); override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check → ok.
- scope extended: src/styles.scss — one engine class `.c-modal-fields` (append only) for the two popups' field stack, so no page-local copy (a hotspot, always allowed).
- behaviour: the invite and add popups are rendered by the team tab inside `@if` (the modal-shell pattern the other popups use), not through a new modal service — reverse: add a service later.
- behaviour: the sign-in window keeps its own `.auth-brand` markup (the P1 fallback in the Reuse Check): it sits inside `app-modal-shell`, whose card is the chrome; only the two public pages use `AuthCardComponent`.
- behaviour: the welcome submit text is a new key `join_submit_team` (the old `join_submit` "הצטרף" stays, append-only dictionary); the locked message keeps the existing `auth_msg_locked` text ("אחרי כמה ניסיונות").
- behaviour: `AuthCardComponent` takes `heading` (not `title`) because the house tooltip lint flags `[title]=` bindings.
- reuse check edited: the plan's AuthCard family is now `auth-card` (a new registry section) and the invite popups name their components, so the kit reuse check matches the registry.

- Round 2 (after merge of origin/orch/pilot-auth): `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors, 74 warnings).
