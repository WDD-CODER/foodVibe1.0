# Plan 886 — Accounts: staff choose their own password after the terms, sign-out-all tooltip, scan limit shown, live updates reconnect

Status: draft
Depends-on: none
Caused-by: 791, 872, 797
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (A1, A2, A3, B1)

## Problem Statement

Four small account and sign-in problems the Human found while running the cards on `orch/pilot-w3`:

1. **A1 — the owner's password stays the staff member's password.** When the owner adds a staff member (`POST /api/v1/business/team`, team-add modal) or resets one (`PUT /api/v1/business/team/:userId/password`), the person signs in with the password the owner typed and nothing ever asks them to choose their own. There is no «must change» flag on the user, and `auth_msg_no_password` («לחשבון הזה עוד לא נקבעה סיסמה…») is in the dictionary but nothing uses it (plan 873 made every bad login answer the same 401, so the key can no longer be reached). Wanted: right after the person accepts the terms, the first screen makes them choose their own password.
2. **A2 — «התנתק מכל המכשירים» has no explanation.** The Human's wording for the sign-out-everywhere button (dictionary `sign_out_everywhere`, today «יציאה מכל המכשירים»). On desktop and tablet it is an icon-only button next to the user name in the header (`header.component.html`, `(click)="signOutEverywhere()"`) with only an `aria-label`. It should explain on hover that it signs the person out of every device. On a phone the same action is a text item in the profile menu (`profile-menu__item`), where the label is visible, so no tooltip there.
3. **A3 — the scan limit box says nothing about the limit.** In the platform business dialog (`platform-business-dialog`), the field «סריקות חשבוניות בחודש» has a fixed hint «ריק = ללא הגבלה» and a line under it («נסרקו {{used}} החודש · {{tokens}} טוקנים») that never shows the limit, so empty and `3` look the same. The business row already carries `aiMonthlyScans` (limit or `null`) and `aiScansThisMonth`.
4. **B1 — live updates do not reach the other browser.** Staff (a second browser) saw neither a new product nor a rename until a reload. Suspected cause, read in `src/app/core/services/live.service.ts`: `start()` sets `running = true`, then `connect()` returns silently when `user.isLoggedIn()` is still false (the user signal is not filled yet on a reload or a fast sign-in), with no retry; every later `start()` call returns at `if (this.running) return`, so the tab never connects until a reload clears `running`. The server side is covered by `server/test/live.test.js`.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm --dir server exec vitest run auth-change-own-password business-team team-invites password-reset ` passes, with cases: adding a staff member sets `mustChangePassword: true`; the owner's reset of a staff password sets it again; `POST /api/v1/auth/change-own-password` with a valid new password clears the flag, stores a new hash that signs in, and answers 200; it answers 409 `NOT_REQUIRED` when the flag is not set, 400 `INVALID_PASSWORD_FORMAT` for a weak password, 400 `PASSWORD_SAME_AS_OLD` for the same password, and 401 without a token; the user returned by login and by `/accept-terms` carries `mustChangePassword`; a password reset by e-mail link and an accepted invite leave the flag false; the endpoint changes only the caller's own record.
- [ ] [auto] `pnpm exec ng test --include src/app/core/components/must-change-password-gate/must-change-password-gate.component.spec.ts --watch=false` passes, with cases: hidden while the terms are not accepted; hidden when the flag is off; shown after the terms are accepted and the flag is on; a mismatch and a weak password show their message and send nothing; a valid save calls the service once and the popup closes; closing it signs the person out.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/user.service.spec.ts --watch=false` passes, with a case: `setOwnPassword` posts the plain password to `change-own-password` and stores the returned user (flag cleared).
- [ ] [auto] `pnpm exec ng test --include src/app/core/components/header/header.component.spec.ts --watch=false` passes, with a case: the header's sign-out-everywhere icon button carries a tooltip with the key `sign_out_everywhere_tip` text, and the phone menu item has no tooltip.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts --watch=false` passes, with cases: an empty limit shows «ללא הגבלה» in the used line; a limit of 3 with 1 used shows the limit and «נשארו 2»; a limit of 0 shows no scans left; the line follows the typed value before saving.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/live.service.spec.ts --watch=false` passes, with cases: `start()` while the user is not yet signed in keeps retrying (backoff) and connects once the user is signed in, with no second `start()`; `stop()` cancels the retry; a signed-in start still connects at once.
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/886-1.spec.ts` (sign in with `signInQa`): a staff account created by the owner with the flag on signs in, accepts the terms, sees the «בחירת סיסמה אישית» popup, and after saving a new password the popup is gone and the page behind it is usable.
- [ ] [human] Owner adds a staff member with a password and the staff signs in in a second browser · accept the terms · the «בחירת סיסמה אישית» popup comes first, before anything else; type a new password twice and save; sign out and in with the new password works, the owner's old one no longer does; the owner resets the staff password and the popup shows again at the next sign-in.
- [ ] [human] Desktop header · hover the small sign-out icon next to your name · a tooltip says it signs you out of every device; on a phone the profile menu shows the text item with no tooltip.
- [ ] [human] Platform dashboard, a business, scans box · leave it empty, then type 3 · the line under the box says «ללא הגבלה» when empty and the limit with what is left when a number is typed.
- [ ] [human] Two browsers, staff in the second · the owner adds a product and renames one · the staff list updates by itself within a few seconds, with no reload; also after the staff reloads the page.

## Execution Mode
- Parallel: yes with plans that do not touch `server/routes/auth.js`, `server/routes/business.js`, the header or `live.service.ts`.
- Concurrent plans: 887, 888, 889 (no shared files). 
- Isolated DB: no — a new optional boolean on `users`, default false; old accounts are untouched.

## Read-Write Scope

```scope
server/models/user.model.js
server/routes/auth.js
server/routes/business.js
server/services/password-reset.js
server/test/auth-change-own-password.test.js
server/test/business-team.test.js
server/test/team-invites.test.js
server/test/password-reset.test.js
src/app/core/models/user.model.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/services/live.service.ts
src/app/core/services/live.service.spec.ts
src/app/core/components/must-change-password-gate/**
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.spec.ts
src/app/core/components/breadcrumbs.md
src/app/appRoot/app.component.html
src/app/appRoot/app.component.ts
src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.ts
src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.html
src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/886-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/886-accounts-own-password-live-reconnect.plan.md
src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts
shared/auth-error-codes.json
src/app/core/utils/auth-messages.util.ts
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
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts
src/app/shared/counter/counter.component.spec.ts
src/app/shared/voice-note/voice-note.component.spec.ts
src/app/shared/month-fig
```

## Read Scope
- `src/app/core/components/terms-gate/terms-gate.component.ts` and `.html` (the pattern to copy), `src/app/core/components/terms-modal/`, `src/app/pages/reset-password/reset-password.page.ts` (password rules and messages), `src/app/core/utils/auth-validation.util.ts` (`validatePassword`), `src/app/core/utils/auth-messages.util.ts`, `server/services/sessions.js`, `server/utils/username.js` (`isValidPlainPassword`), `server/test/live.test.js`, `server/routes/live.js` (ticket route), `src/app/shared/tooltip/tooltip.directive.ts`, `docs/brain/invariants.md`, `docs/agent/standards-security.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new endpoint changes only the caller's own user record (id from the signed token, never from the request); `business.js` adds one field to two writes the owner already may do (add staff, reset a staff password), both still `ownerOnly` and still looked up inside the token's business; no money field, no business setting and no cross-business read is added.
- INV-2: preserves — the new flag and route touch only the caller's own user record; no query leaves its business scope.
- INV-4: preserves — `users` is a server-only Mongoose model, not a shared entity schema; no entity shape in `shared/schemas` changes, and the generic write path is not touched.
- INV-6: preserves — no AI call is added.

## Reuse Check
- `must-change-password-gate` — family: modal-shell — rung: 3 — why: the terms gate shows a non-dismissible popup after sign-in; this second gate follows the same shape and sits right after it. It uses `app-modal-shell`, `app-form-field`, `validatePassword` and the reset page's password rules; no new `.c-*` class.
- `UserService.setOwnPassword` — family: http — rung: 3 — why: one method beside `acceptTerms`-style user writes; it posts to the new route and stores the returned user, as the other user writes do.


## Adopt Check
- none — why: no package is added; the password is hashed on the server with `derivePasswordHash` that plan 788 already added.

## Defaults
- modal-centered — applies — how: the gate is an `app-modal-shell` popup.
- modal-scrollable — applies — how: title, `.c-modal-body` and `.c-modal-actions` sit straight inside the shell.
- house-keyboard-focus — applies — how: the first field takes focus on open; Enter saves; Escape and close sign the person out, as the terms gate does (the person cannot skip the choice).
- disabled-explains-why — applies — how: the save button uses `appDisabledWhy` with the missing or invalid rule (too short, needs a letter and a number, does not match) instead of a bare `disabled`.
- hints-in-tooltips — applies — how: the sign-out-everywhere explanation is an `[appTooltip]` on the icon button; the password rules show as the field's error line only after a try, no hint text on the popup.
- house-tooltip — applies — how: the shared `[appTooltip]`, no browser title.
- tooltip-tap-dismiss — applies — how: the shared directive already does it; the tooltip is only on the icon button, which exists above phone width.
- loading-and-error-states — applies — how: a failed save shows a readable message through `authMessageFor` and keeps the popup open; the save button shows its saving state.
- live-summary — exception — why: the scan line of the platform dialog is a short «used / limit / left» text, not a summary box with totals; it still follows the typed value through a `computed()`.
- confirm-destructive-action — exception — why: nothing stored is deleted; the sign-out-everywhere action keeps its existing confirm.
- unit-dropdown-add — exception — why: no unit dropdown is touched.
- unsaved-changes-on-leave — exception — why: the gate is a one-field popup, not an editable form page; leaving it signs the person out by design.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a restaurant owner, I want a staff member I add to choose their own password right after accepting the terms, so I do not know the password they use.
- As a staff member, I want to be asked once for my own password and then work normally.
- As a signed-in person, I want to see on hover what the sign-out-everywhere icon does before I press it.
- As the platform admin, I want the scans box to show the limit and what is left, so I can tell «ללא הגבלה» from a number.
- As a staff member, I want the owner's changes to show up on my screen without a reload.

## Functional Requirements

### Must Have (P0)
1. **Flag.** `users` gets `mustChangePassword: Boolean, default false` (`server/models/user.model.js`). `POST /business/team` creates the staff user with `mustChangePassword: true`. `PUT /business/team/:userId/password` sets it to true in the same `$set` that stores the new hash (the existing session revoke stays). Password reset by e-mail link (`consumeResetToken`) and an accepted invite set it to false; sign-up and the owner's own password are never flagged.
2. **The flag reaches the client.** `toPublicUser` in `server/routes/auth.js` adds `mustChangePassword: user.mustChangePassword === true`; the client `User` model gets `mustChangePassword?: boolean`. Login, refresh, `/accept-terms` and `/switch-business` already return `toPublicUser`, so all carry it.
3. **Endpoint.** `POST /api/v1/auth/change-own-password` body `{ password }` (plain, 8–128 characters, a letter and a digit, `isValidPlainPassword`), behind `verifyToken` and the existing `refreshLimiter`. The user id comes from the token. It answers 409 `NOT_REQUIRED` unless the stored user has `mustChangePassword: true`; 400 `INVALID_PASSWORD_FORMAT`; 400 `PASSWORD_SAME_AS_OLD` (checked with `verifyPbkdf2`, as the reset does); on success it stores `derivePasswordHash(password)`, sets `mustChangePassword: false`, clears `failedAttempts` and `lockedUntil`, and answers `{ user }` (the public user). Sessions are not revoked (the person is signed in on this device on purpose). It writes the log event `auth.change_own_password.done` with the user id and never the password.
4. **The gate.** New `app-must-change-password-gate`, mounted in `app.component.html` right after `<app-terms-gate />`. `isVisible_` is true only when a real user is signed in, the user's `termsAcceptedVersion` equals the current terms version (the terms gate is done, or not showing), and `mustChangePassword` is true. It is an `app-modal-shell` popup, not dismissible except by signing out (the same behaviour as the terms gate's close). Title «בחירת סיסמה אישית»; two fields (new password, confirm) with the show/hide toggle the reset page uses; validation through `validatePassword` plus a match check; on save `UserService.setOwnPassword` posts it, the stored user replaces the signal and the popup disappears.
5. **A2 tooltip.** The header's icon button gets `[appTooltip]="'sign_out_everywhere_tip' | translatePipe"`, with the existing `aria-label` kept. The phone profile-menu item keeps its text and gets no tooltip.
6. **A3 scan line.** `scansUsedText()` becomes a `computed()` over the typed `scans_()` value and the business's used count: empty → «נסרקו {{used}} החודש · {{tokens}} טוקנים · ללא הגבלה»; a number N → «נסרקו {{used}} מתוך {{limit}} החודש · נשארו {{left}} · {{tokens}} טוקנים» with `left = max(0, N − used)`. The static field hint stays «ריק = ללא הגבלה».
7. **B1 reconnect.** In `live.service.ts` a `connect()` that finds the user not signed in does not give up: it schedules a retry through the existing backoff (`scheduleRetry`) while `running` is true; once the user is signed in the retry connects. `stop()` clears the retry. A cheaper equivalent is allowed if the spec proves the same: `start()` while not signed in does not set `running` (and `UserService` calls it again after sign-in, which it already does at both call sites).

### Should Have (P1)
- A short line under the title: «בחרו סיסמה שרק אתם מכירים. בעל העסק לא יראה אותה.»

## UI/UX Notes
- Page recipe: none — a popup mounted at the app root and a header tooltip; no page frame changes.
- Dictionary keys (`public/assets/data/dictionary.json`, append only): `must_change_pw_title` «בחירת סיסמה אישית», `must_change_pw_intro` «בחרו סיסמה שרק אתם מכירים. בעל העסק לא יראה אותה.», `must_change_pw_save` «שמירה והמשך», `sign_out_everywhere_tip` «מנתק אתכם מכל המכשירים שבהם אתם מחוברים», `platform_ai_scans_used_unlimited` «נסרקו {{used}} החודש · {{tokens}} טוקנים · ללא הגבלה», `platform_ai_scans_used_limit` «נסרקו {{used}} מתוך {{limit}} החודש · נשארו {{left}} · {{tokens}} טוקנים». The password field labels reuse `new_password`, `confirm_password`, `show_password`, `hide_password`; errors reuse `password_too_short`, `password_needs_letter_and_number`, `passwords_do_not_match`, `auth_msg_password_same_as_old`.
- The dictionary key `sign_out_everywhere` («יציאה מכל המכשירים») is the label today; the Human wrote «התנתק מכל המכשירים». Keep the stored label as it is (changing a label is not asked); the tooltip wording is new.
- The gate follows the look of the terms popup: `app-modal-shell size="md"`, logical CSS only.

## Atomic Sub-tasks

- [x] 886-1: Remember that a staff password was set by the owner — add the `mustChangePassword` flag to users, set it on add and on owner reset, clear it on e-mail reset and invite — server/models/user.model.js, server/routes/business.js, server/services/password-reset.js, server/test/business-team.test.js, server/test/team-invites.test.js, server/test/password-reset.test.js
- [x] 886-2: Let a person set their own password once, from their own account — new change-own-password route, public user carries the flag — server/routes/auth.js, server/test/auth-change-own-password.test.js, src/app/core/models/user.model.ts
- [x] 886-3: Ask for a personal password right after the terms — new gate popup next to the terms gate, `UserService.setOwnPassword` — src/app/core/components/must-change-password-gate/**, src/app/core/services/user.service.ts, src/app/core/services/user.service.spec.ts, src/app/appRoot/app.component.html, src/app/appRoot/app.component.ts
- [x] 886-4: Say what the sign-out-everywhere icon does — tooltip on the header icon button, none on the phone menu — src/app/core/components/header/header.component.html, src/app/core/components/header/header.component.ts, src/app/core/components/header/header.component.spec.ts
- [x] 886-5: Show the scan limit and what is left in the platform business dialog — the used line follows the typed limit — src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.ts, src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.html, src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts
- [x] 886-6: Make the live channel keep trying until the person is signed in — retry in `connect()`, spec for start-before-sign-in; if the fix is larger than this, stop and park it (see Execution Notes) — src/app/core/services/live.service.ts, src/app/core/services/live.service.spec.ts
- [x] 886-7: Add the new words to the dictionary and the maps — keys in UI/UX Notes; breadcrumbs, component-families and inventory lines for the gate — public/assets/data/dictionary.json, src/app/core/components/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [x] 886-8: Add the sign-in card for the personal-password popup — `e2e/ui/886-1.spec.ts` with `signInQa` — e2e/ui/886-1.spec.ts

## Technical Considerations
- Dependencies: `UserService`, `TermsService`, `PasswordResetService` password rules, `derivePasswordHash` and `verifyPbkdf2` (`server/services/password-reset.js`), `revokeAllSessions` (kept as is).
- New files: `src/app/core/components/must-change-password-gate/` (component, html, spec), `server/test/auth-change-own-password.test.js`, `e2e/ui/886-1.spec.ts`.
- Model changes: `users.mustChangePassword`; client `User.mustChangePassword`.
- Backend / API: one new route. A dedicated endpoint (not the generic `/data/:type`) because the password hash and the flag are auth fields that never go through the generic write path.
- **Security surface (auth).** The route is on the sign-in path: it needs a valid access token, takes the user id only from the token, works only while the flag is set (so a stolen token cannot silently change a normal account's password without the current one), hashes on the server, rate-limits with `refreshLimiter`, answers the same errors as the reset flow, and never logs the password or a hash. The owner never learns the new password. The gate itself is a screen, not a lock: until the person saves, the API still accepts the owner-set password's token (the owner already knows that password; it is not a new door) — a server-side block of every other route while the flag is set is out of scope (see Out of Scope). The `orch-security` reviewer runs on this diff (`server/routes/auth.js`).
- `decision:` the endpoint only works while `mustChangePassword` is true. A general «change my password with the current one» is a separate feature (it needs the current password field and a settings screen).
- `decision:` other sessions are not revoked on a self-change (the owner's reset already revokes them when it sets the flag).
- `decision:` `auth_msg_no_password` stays in the dictionary, unused; the dictionary is append-only and the key harms nothing. A later cleanup plan may remove it.
- `decision:` a staff member added by the invite link (plan 791) chooses their own password at accept time, so the flag stays false there.
- B1 triage: confirm the cause first with a failing spec (`start()` while `isLoggedIn()` is false, then the user signal fills in). If the cause is different (for example the server never publishes for the staff's business, or the ticket route refuses), write what was found in Execution Notes. **If the fix turns out to be big, stop, park B1 (leave 886-6 unticked with the finding) and say so in Execution Notes — the Human said sockets are planned later anyway.** The rest of the plan does not wait on it.
- Project checks: `docs/agent/plan-checks.md` — the `log-query` Done-when item is above; the `[ui]` card uses `signInQa`; Reuse Check is filled; breadcrumbs of `src/app/core/components/` are in scope.

## Out of Scope
- A general «change my password» screen with the current password, and blocking every API call while `mustChangePassword` is true.
- Forcing the owner or an invited person to change anything; the owner's own sign-up password.
- Changing the label `sign_out_everywhere` to «התנתק מכל המכשירים».
- Replacing the live channel with sockets (planned later).
- Removing `auth_msg_no_password` from the dictionary.

## Critical Questions
- none. Choices the Human did not state are `decision:` lines in Technical Considerations and Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback of 2026-12-09 (A1, A2, A3, B1) and the investigation findings.
- decision: the gate is shown only after the terms are accepted (the terms gate keeps its order), and closing it signs the person out, as the terms gate does.
- decision: the A2 tooltip is on the icon button only; the phone profile-menu item shows its text.
- decision: the used line shows «ללא הגבלה» when the field is empty and the limit plus what is left when a number is typed; the typed (unsaved) value drives it.
- decision: B1 is fixed here only if it is the small `connect()` retry; otherwise parked (see Technical Considerations).
- 2026-12-10 (builder): built; 886-2 stays open. `server/test/auth-messages.test.js` ("lists every error code written in server/routes/auth.js") fails on the new `NOT_REQUIRED`. Needs two files outside the scope: one line in `shared/auth-error-codes.json` and one row `NOT_REQUIRED: 'auth_msg_general'` in `src/app/core/utils/auth-messages.util.ts`.
- B1 finding: the new specs failed-by-design case (`start()` before sign-in) is fixed by the `connect()` retry, but every current caller of `start()` (`user.service.ts` `refreshToken` and `_startSessionTimer`) sets the user first, so this may not be what the Human saw. The two-browser `[human]` card decides it.
- `pnpm --dir server exec vitest run auth-change-own-password business-team team-invites password-reset auth-messages auth-terms` → exit 1, 81 passed, 1 failed (the code-list test above).
- `pnpm exec ng test --watch=false --include <gate, user.service, header, platform-business-dialog, live.service, terms-gate, app.component, auth-messages.util specs>` → 149 SUCCESS.
- `pnpm run build` → exit 0. `pnpm run lint` → 0 errors, 75 warnings. `node scripts/inventory.mjs --check` → INVENTORY: ok.
- `[ui]` `e2e/ui/886-1.spec.ts`: written, not run.
- 2026-12-10 (builder, resume): ask 886-1 answered `approved:` — added `NOT_REQUIRED` to `shared/auth-error-codes.json` and its row (`auth_msg_general`) in `auth-messages.util.ts`; 886-2 done.
- Step 0 (drift): bd35dab9 ok · c679f36a ok · 3bd6fa81 ok (the plan's own commits).
- `pnpm --dir server exec vitest run auth-change-own-password business-team team-invites password-reset auth-messages auth-terms` → exit 0, 82 passed.
- `pnpm --dir server exec vitest run auth- business- team- password-reset session-cutoff permissions live.test cross-business invariants access v2-enforcement assistant-flow-dictionary` → exit 0, 38 files, 553 passed.
- `pnpm exec ng test --watch=false` with `--include` for the gate, user.service, header, platform-business-dialog, live.service, terms-gate, app.component, auth-messages.util, auth-modal, join, reset-password, team-tab, team.service, password-reset.service and auth.interceptor specs → exit 0, 242 SUCCESS.
- `builder-tests.mjs` lists 560 files (nearly every suite); only the related ones above were run, the full suites are left to the gate.
- 2026-12-10 (builder, gate-1): the 21 `test:ci` failures are outside the scope and are not from this plan. With `src/` and the dictionary put back to `origin/orch/pilot-w3`, 20 of them fail the same way. The ChromeHeadless window is 749px: a phone before plan 874 (up to 767), not after it (up to 599), so a click no longer opens a tooltip and the restaurant-menu columns differ. The 21st (`bookingIcs`) passes when `public-request/**` runs alone (29/29).
- 2026-12-10 (builder, ask 886-2 answered): no spec edit needed. The run branch, merged into this branch, already fixes these tests (`e6ffad60`, `66364796`); the 7 spec files below run `133 SUCCESS`.
- 2026-12-10 (builder, resume): `kit-manifest-check` failed on a duplicate `scripts/test-server.mjs` entry that the run branch already has; removed the entry without `refs`.
  Files: `restaurant-menu.page.spec.ts` (10), `inventory-product-list.component.spec.ts` (4), `counter.component.spec.ts` (2), `business-settings-tab.component.spec.ts`, `month-figures.component.spec.ts`, `voice-note.component.spec.ts`, `client-list.component.spec.ts` (1 each). The first two are already fixed in `8d757712` (`park/pilot-w3-891`).
