# Plan 791 — Invite staff by email, and end a removed person's sessions

Status: draft
Depends-on: 789, 801
Snapshot: 92d6e11d

## Problem Statement

Today the owner adds a cook by typing a username AND a password for them (`POST /api/v1/business/team`,
`server/routes/business.js` ~350). The owner then has to tell the cook that password by phone or chat, so the owner
knows the cook's password and nobody checks it is the cook's real email. There is no way to see who was asked but has
not joined.

When the owner removes a person (`DELETE /team/:userId`, ~393) the server only stamps `removedAt`. What that stops, and
what it does not, was checked in the code:

- `POST /auth/refresh` already refuses a removed user (`blockedReason` returns `USER_REMOVED`, 401, cookie cleared). So
  the 30-day refresh cookie (`REFRESH_TOKEN_EXPIRY = '30d'`) cannot renew a removed person's session.
- `verifyToken` (`server/middleware/auth.js`) only checks the access-token signature, never the user. The access token
  lives 15 minutes (`ACCESS_TOKEN_EXPIRY = '15m'`). So a removed person can keep reading and writing for up to 15
  minutes after removal. That is the real window — not 30 days. The Human accepted this tail (2026-12-02).
- Refresh tokens are stateless JWTs (`{ userId }`), so nobody can end all of one person's sessions. Plan 789 adds
  `sessionsValidFrom` on the user (checked at `/refresh`) and `revokeAllSessions(userId)` in `server/services/sessions.js`;
  this plan uses it on removal and offers it to a signed-in person as a route (`POST /auth/logout-all`).

This plan is the server side and the team screen. The page the emailed link opens (`/join/:token`) is plan 802; the
"sign out of all devices" button is plan 792.

## Goals & Success Criteria

**Primary:** the owner invites a team member by email from the team screen, sees who has not joined yet (with resend and
cancel), the server can accept the invitation and sign the person in, and removing a person ends every refresh session
at once.

- [auto] `cd server && npx vitest run server/test/team-invites.test.js` → all tests pass (invite create/resend/cancel, accept, single use, expiry, wrong role 403, removal ends refresh, logout-all ends refresh)
- [auto] `cd server && npx vitest run server/test/business-team.test.js` → all tests pass (the owner-sets-password path is unchanged)
- [auto] `pnpm run test:ci` → exits 0, no `FAILED` line
- [auto] `pnpm run build` → exits 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] Open `/settings?tab=team` as the QA owner, press the invite button → the text "שלח הזמנה" is on the page (`e2e/ui/791-1.spec.ts`)
- [human] The owner invites a real email address from the team tab: the toast says "ההזמנה נשלחה", a row with the email and the text "הוזמן, עדיין לא הצטרף" appears, and the email arrives with a link (opening the link needs plan 802; sending needs the mail key from plan 789 set on the host)
- [human] The owner presses resend on that row, then cancel and confirms; the row disappears and the earlier link no longer works (checked together with the join page, which is the later plan 802)
- [human] The owner removes a staff member added with "add without email"; the member's other signed-in browser asks for a sign-in again within 15 minutes; the team list no longer shows them
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (the team tab's invite list when the invite request fails)
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (cancel on an invite row in the team tab)
- [human] the list's page with no items · open the page · a message says the list is empty (a business with no staff and no invites)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (the invite rows' resend and cancel are icon buttons too)
- [human] On the host, the app base-URL env var that plan 789 uses for its reset links is set to the live app address (the Human sets it; this plan never holds a value)

## Execution Mode
- Parallel: no — shares `server/routes/auth.js`, `server/routes/business.js`, the team tab and the dictionary with plans 789 and 801, which must be merged first
- Concurrent plans: none
- Isolated DB: no — one new server-only collection, no existing data reshaped

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/models/team-invite.model.js
server/services/team-invites.js
server/routes/business.js
server/routes/auth.js
server/test/team-invites.test.js
server/test/business-team.test.js
test/team-invites.test.js
server/breadcrumbs.md
src/app/pages/settings/services/team.service.ts
src/app/pages/settings/components/team-tab/team-tab.component.ts
src/app/pages/settings/components/team-tab/team-tab.component.html
src/app/pages/settings/components/team-tab/team-tab.component.spec.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
public/assets/data/dictionary.json
e2e/ui/791-1.spec.ts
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
src/app/pages/settings/settings.page.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
```

(16 lines, 15 real files — `test/team-invites.test.js` is the same test file as `server/test/team-invites.test.js`, listed
twice only because the scope gate looks for it relative to `server/`. `src/app/core/services/user.service.ts` gets two small
methods: `acceptInvite` for the join page of plan 802 and `signOutEverywhere` for plan 792, so neither plan touches this file.)

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every new team route sits behind the existing `ownerOnly` middleware (`assertCan(req, res, 'manageTeam', …)`), so staff and consultants get the same 403 `FORBIDDEN` as on today's team routes; an invite always carries the `businessId` of the owner's signed token, never one from the request body; `POST /auth/accept-invite` makes the user `businessRole: 'staff'`, `isPlatformAdmin: false`, in the invite's business only.
- INV-2: preserves — an accepted invite creates the staff user exactly as today's `POST /team` does: no data clone, the person shares the business's own copy; `lastSyncedMasterVersion` is copied from the business.
- INV-4: preserves — invites are a server-only collection written only by `server/services/team-invites.js` (never through `/api/v1/data`), every body is checked in the route (email shape, username rule, password-hash shape, token shape); no shared entity shape changes.

## Reuse Check

- Server-only `TeamInvite` model and `server/services/team-invites.js` — family: server-auth — rung: 3 — why: same pattern as `businessAccess` in `server/services/access.js` (server-only security data, one service as the only reader and writer); uses `newPublicToken` / `isPublicTokenShape` from `server/utils/public-token.js` for the token, `newId` from `server/utils/id.js`, `sendMail` from plan 789's `server/services/mail.js`, and `revokeAllSessions` from plan 789's `server/services/sessions.js`
- Team tab invite rows — family: chip — rung: 1 — why: status shown with the existing `.c-chip`; resend and cancel are the existing `.c-icon-btn` (icons `send`, `x`, both already registered in `src/app/app.config.ts`)

## Adopt Check

- none — why: tokens come from `node:crypto` via `server/utils/public-token.js`, mail from plan 789's `server/services/mail.js`; no npm package is added.

## Defaults

- confirm-destructive-action — applies — how: `ConfirmModalService` before cancelling an invite; removing a member keeps its existing confirm
- empty-state-on-list — applies — how: the team list keeps `app-empty-state` (`team_empty`); it now shows only when there are no staff AND no invites
- loading-and-error-states — applies — how: the team tab shows a toast and keeps the list when loading invites fails
- app-list-container — exception — why: the invite rows are extra rows inside the existing team list panel, not a list page of their own
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of `src/styles.scss` (`$break-phone-max`, `$break-tablet-max`); the invite rows add no new media query
- row-action-icons — applies — how: `.c-icon-btn` with Lucide icons `send` (resend) and `x` (cancel), as the team row already uses `.c-icon-btn` with `trash-2` for remove
- unsaved-changes-on-leave — exception — why: the invite form is one email field inside the settings team tab, which already sits under the settings route's `pendingChangesGuard` (plan 498)

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm what plans 789 and 801 leave behind: `server/services/mail.js` exports `sendMail({ to, subject, html, text })`;
`server/services/sessions.js` exports `revokeAllSessions(userId)`; the user record has `sessionsValidFrom` and
`POST /auth/refresh` in `server/routes/auth.js` refuses a refresh token issued before it; plan 801's owner reset
action is on the team tab. If `revokeAllSessions` or the refresh check is missing, STOP and tell the Human (this plan
does not build it); if a name differs, use the real one and note it in `## Execution Notes`.

## User Stories
- As an owner, I want to invite a cook by email so that I never have to choose or pass on their password.
- As an owner, I want to see who I invited but who has not joined, and to resend or cancel it, so that old links do not stay open.
- As an owner, I want a person I remove to be locked out at once, so that a fired cook cannot keep working on my recipes and prices.
- As an owner with a cook who has no email, I want to keep adding them with a password I set, so that they can still work.

## Functional Requirements

### Must Have (P0)
- [ ] Owner-only `POST /api/v1/business/team/invites` `{ email }` creates an invite and emails a single-use link valid 7 days
- [ ] `GET /api/v1/business/team/invites` lists the business's open invites (pending and expired), newest first
- [ ] `POST /api/v1/business/team/invites/:id/resend` replaces the token (the old link stops working) and sends again; `DELETE …/invites/:id` cancels
- [ ] Public `GET /api/v1/auth/invite/:token` (business name and the invited email only) and `POST /api/v1/auth/accept-invite` create the staff user and sign them in; `UserService.acceptInvite` calls the second
- [ ] A token works exactly once: a second use, a cancelled, replaced or expired invite is refused
- [ ] `DELETE /team/:userId` ends all of the removed person's refresh sessions; the removal text says an open device can work for up to 15 more minutes
- [ ] `POST /api/v1/auth/logout-all` (any signed-in user) ends all of the caller's refresh sessions and clears this device's cookie; `UserService.signOutEverywhere()` calls it (the button is plan 792)
- [ ] Team tab: invite by email, "invited, not yet joined" rows with resend and cancel; the owner-sets-password form stays as "add without email"

### Should Have (P1)
- [ ] A failed email send (including production with no mail key yet) keeps the invite and tells the owner "saved, email failed — resend"
- [ ] A resend is refused for 60 seconds after the last send (`TOO_SOON`)

### Nice to Have (P2)
- [ ] Copy-the-link button for the owner when the email does not arrive (follow-up; needs the token stored or shown once)

## UI/UX Notes
- Page recipe: recipe-settings — settings (team tab): the frame is unchanged; only the content of the Team group grows. (The join page and its recipe are plan 802.)
- Hebrew RTL, `dir="rtl"`, logical CSS properties only.
- Team tab, top row: primary button `team_invite_by_email` (data-testid `team-invite-open`); next to it a quiet button `team_add_without_email` that opens today's username + password form. The invite form is one email field + `team_invite_send` + `cancel`, with the hint `team_invite_hint`.
- Team list: members first (unchanged), then one row per open invite: the email, chip `team_invite_pending` (or `team_invite_expired` in a different chip colour when `expiresAt` is past), `team_invite_expires` + date, a resend icon-button (`send`) and a cancel icon-button (`x`). Phone: rows stay one line; actions stay icon-only with aria-labels. Plan 801's reset action on a member row stays as it is.
- New keys in `public/assets/data/dictionary.json` (append only): `team_invite_by_email` "הזמן באימייל" · `team_add_without_email` "הוסף בלי אימייל" · `team_invite_hint` "חבר הצוות יקבל קישור לאימייל ויבחר בעצמו שם משתמש וסיסמה" · `team_invite_send` "שלח הזמנה" · `team_invite_sent` "ההזמנה נשלחה" · `team_invite_sent_failed` "ההזמנה נשמרה אך שליחת האימייל נכשלה. נסה לשלוח שוב" · `team_invite_resend` "שלח שוב" · `team_invite_resent` "ההזמנה נשלחה שוב" · `team_invite_cancel` "בטל הזמנה" · `team_invite_cancel_confirm` "לבטל את ההזמנה? הקישור שנשלח יפסיק לעבוד" · `team_invite_canceled` "ההזמנה בוטלה" · `team_invite_pending` "הוזמן, עדיין לא הצטרף" · `team_invite_expired` "ההזמנה פגה" · `team_invite_expires` "בתוקף עד" · `team_invite_email_taken` "האימייל הזה כבר רשום במערכת" · `team_invite_too_many` "יש יותר מדי הזמנות פתוחות. בטל הזמנה ישנה ונסה שוב" · `team_invite_too_soon` "ההזמנה נשלחה הרגע. נסה שוב בעוד דקה" · `team_remove_signed_out` "חבר הצוות הוסר ויצא מכל המכשירים. מכשיר פתוח יכול לעבוד עד 15 דקות". Reused existing keys: `email`, `cancel`, `remove`, `server_error`, `team_empty`, `team_member_added`, `email_invalid`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Store invitations safely so a leaked database never leaks a working link — new server-only model: `_id`, `businessId`, `email` (lower case), `tokenHash` (SHA-256 hex of the token; the token itself is never stored or logged), `invitedBy`, `createdAt`, `expiresAt` (now + 7 days), `lastSentAt`, `usedAt`, `canceledAt`; unique index on `tokenHash`, index on `{ businessId, email }` — `server/models/team-invite.model.js`
- [x] A2: One service owns the invite rules so routes stay thin — `createInvite(business, invitedBy, email)` (refuses an email already on any user → `EMAIL_TAKEN`; an open invite for the same business and email is treated as a resend; at most 20 open invites per business → `TOO_MANY_INVITES`), `resendInvite` (new token, `expiresAt` reset to 7 days, replaces the hash so the old link dies, refuses within 60 s of `lastSentAt` → `TOO_SOON`), `cancelInvite`, `listOpenInvites`, `previewInvite(token)`, `claimInvite(token)` (one atomic `findOneAndUpdate` on `{ tokenHash, usedAt: null, canceledAt: null, expiresAt > now }` setting `usedAt`, so two clicks cannot both win), `releaseClaim` (puts `usedAt` back when the user insert fails), and `sendInviteEmail` (builds `<base URL>/join/<token>` from the app base-URL env var plan 789 reads for its reset links — read it in `server/services/mail.js` or the reset route for the exact name; Hebrew subject "הוזמנת להצטרף אל <business name> ב-FoodVibe", html and text bodies, no password in the mail; calls `sendMail`; any send error, including production with no mail key set yet, is logged as `business.team.invite_mail_failed` without the token and returned as `emailSent: false` — the invite is kept) — `server/services/team-invites.js`
- [x] A3: Let the owner invite, list, resend and cancel from the server — in `server/routes/business.js` add `POST /team/invites` `{ email }` (400 `INVALID_EMAIL` with the same pattern as sign-up; 201 `{ _id, email, createdAt, expiresAt, lastSentAt, status: 'pending', emailSent }`), `GET /team/invites`, `POST /team/invites/:id/resend`, `DELETE /team/invites/:id`, all `verifyToken, ownerOnly`, and the existing `teamLimiter` on the two that send mail; an id from another business answers 404 `NOT_FOUND`; staff and consultant get the existing 403 `FORBIDDEN` shape; log events carry the invite id, never the token — `server/routes/business.js`
- [x] A4: Let the invited person set their own username and password — in `server/routes/auth.js` add public `GET /invite/:token` (`isPublicTokenShape` else 404 `INVITE_INVALID`; 404 for unknown, used or cancelled, 410 `INVITE_EXPIRED`; returns `{ businessName, email }` only) and `POST /accept-invite` `{ token, name, password, termsVersion }` (rate limited with `refreshLimiter`; `TERMS_NOT_ACCEPTED`, `INVALID_USERNAME`, `INVALID_PASSWORD_FORMAT`, `USERNAME_TAKEN` exactly as in sign-up; the password arrives hashed by the browser as in sign-up (`salt:hash`) and is stored as sign-up stores it; claim the invite, create the user with the invite's email, `businessRole: 'staff'`, the business's `lastSyncedMasterVersion`, terms proof stored like sign-up; if the insert fails release the claim; then sign in exactly like `/login` — `signAccess`, refresh cookie, `toPublicUser` — and answer 201 `{ token, user }`) — `server/routes/auth.js`
- [x] A5: End a removed person's sessions at once — in `DELETE /team/:userId` call `revokeAllSessions(userId)` from `server/services/sessions.js` (plan 789) right after the `removedAt` update and log `business.team.sessions_revoked`; items they made stay, as today; the answer stays `{ ok: true }` — `server/routes/business.js`
- [x] A6: Let any signed-in person end all their sessions on the server — in `server/routes/auth.js` add `POST /logout-all` (`refreshLimiter`, `verifyToken`): call `revokeAllSessions(req.user.userId)`, clear this device's refresh cookie like `/logout`, answer `{ ok: true }`. This device's access token is dropped by the client; other devices lose theirs within 15 minutes — `server/routes/auth.js`
- [x] A7: Prove the server rules with tests on a throwaway database — new `server/test/team-invites.test.js` (mock `server/services/mail.js` `sendMail`): owner creates (mail called once, link holds a 32-character token, stored row holds only the hash), duplicate email → 409 `EMAIL_TAKEN`, same-email re-invite = resend, 21st open invite → 409, resend kills the old link and is refused inside 60 s, cancel kills the link, expired → 410, accept creates a staff user in the right business with the right role and a refresh cookie, second accept with the same token fails, `USERNAME_TAKEN` leaves the invite usable, send failure → 201 with `emailSent: false` and the row kept, staff and consultant tokens get 403 on every new team route, another business's invite id → 404, removal makes the removed user's refresh token fail, `POST /auth/logout-all` makes the caller's old refresh token fail — `server/test/team-invites.test.js`, `server/breadcrumbs.md` (new model, service and routes)
- [x] A8: Give `UserService` the two session calls the screens need — `acceptInvite(token, name, password, termsVersion)` beside `login` (POST `accept-invite`, then store token and user, start the refresh timer, reload the data services, log `auth.invite_accepted` with the user id only) and `signOutEverywhere()` (POST `logout-all`, then the same local clean-up as `logout()`; on failure the person stays signed in and the error reaches the caller); specs for both — `src/app/core/services/user.service.ts`, `src/app/core/services/user.service.spec.ts`
- [x] A9: Give the team tab an email invitation flow with an "invited, not yet joined" list — `TeamService` gets `invites_` (readonly signal), `loadInvites`, `inviteStaff(email)`, `resendInvite(id)`, `cancelInvite(id)` mapping 409 `EMAIL_TAKEN` → `team_invite_email_taken`, 409 `TOO_MANY_INVITES` → `team_invite_too_many`, 429 or `TOO_SOON` → `team_invite_too_soon`, 400 → `email_invalid`, `emailSent: false` → `team_invite_sent_failed`; the tab shows the invite button first and "add without email" as the quiet second button, validates with `validateEmail`, lists open invites under the members with chip, expiry, resend and cancel (cancel asks first), and the empty state shows only with no staff and no invites; the removal toast becomes `team_remove_signed_out`. Owner only (the settings page already hides the tab from everyone else). Build on plan 801's changes to the same tab. Then add the keys in UI/UX Notes to the dictionary (append only) and the `[ui]` spec for the invite form — `src/app/pages/settings/services/team.service.ts`, `src/app/pages/settings/components/team-tab/team-tab.component.ts`, `src/app/pages/settings/components/team-tab/team-tab.component.html`, `src/app/pages/settings/components/team-tab/team-tab.component.spec.ts`, `public/assets/data/dictionary.json`, `e2e/ui/791-1.spec.ts`

## Technical Considerations
- Dependencies: plan 789 (`server/services/mail.js`, `server/services/sessions.js`, `sessionsValidFrom`, the `/refresh` check, the base-URL env var) and plan 801 (reset action on the team tab); `server/utils/public-token.js`, `server/utils/username.js`, `server/utils/id.js`, `server/services/access.js` through `signAccess`; client `UserService`, `UserMsgService`, `ConfirmModalService`, `auth-validation.util.ts`.
- New files needed: `server/models/team-invite.model.js`, `server/services/team-invites.js`, `server/test/team-invites.test.js`, `e2e/ui/791-1.spec.ts`.
- Model changes: new Mongoose model `TeamInvite` (server-only). `User` is not changed here (`sessionsValidFrom` is plan 789's).
- Backend / API: new — `POST|GET /api/v1/business/team/invites`, `POST /…/invites/:id/resend`, `DELETE /…/invites/:id`, public `GET /api/v1/auth/invite/:token`, public `POST /api/v1/auth/accept-invite`, `POST /api/v1/auth/logout-all`. Changed — `DELETE /api/v1/business/team/:userId` also revokes sessions. A dedicated endpoint (not `/api/v1/data`) is justified: the record holds a credential hash, must never be readable or writable by a client, and has no sync, clone or lineage needs.
- Auth and validation: invite routes owner-only through `assertCan('manageTeam')` (INV-1: a consultant may not). `accept-invite` and `invite/:token` are public: the unguessable 24-byte token is the credential, shape-checked before any read, rate limited. Email is checked with the sign-up pattern and lower-cased; username with `isValidUsername`; password with `isValidPasswordHash`. The invited email is trusted as verified because only its inbox received the link.
- Security surface: a new public credential (the link). Controls: store only the SHA-256 hash, single use by atomic claim, 7-day expiry, a resend replaces the token, cancel kills it, no token in logs, mail contains no password, the 20-open-invites cap and `teamLimiter` limit the owner's mail volume (free-tier mail quota), `refreshLimiter` limits guessing. Env var: plan 789's app base-URL var (name only; the Human sets the value). With no mail key set the invite is still saved and the owner sees "saved, email failed". Unknown, used and cancelled tokens answer the same 404; expired is a distinct 410 because the token is already proven valid.
- Data / migration: new collection `teamInvites`, created on first write; no migration, no change to existing documents. Old invites are kept (status history); a cleanup job is follow-up. `server/routes/generic.js` is not touched because the collection is not served through the generic contract.
- Project checks: log-query check included; `breadcrumbs.md` listed for `server/`; dictionary append-only; no new Lucide icon (`send`, `x` are registered); reuse check filled; page recipe named; Hebrew RTL and logical CSS only.

## Out of Scope
- Plan 802: the `/join/:token` page the email link opens, its route and the public-form page recipe. It is built after this plan; before it exists the emailed link has no page to open.
- Plan 792: the "sign out of all devices" button in the header and mobile profile menu (this plan only builds its server route and `signOutEverywhere`).
- Follow-up: copy-the-link button for the owner; a purge job for old invites; choosing the person's access level at invite time.
- Follow-up: ending an access token before its 15 minutes run out (the Human accepted the tail).
- Inviting a second owner, a consultant or a platform admin (consultants stay a separate grant flow, `server/routes/access.js`).
- Moving an existing user from another business into this one (one email = one account = one business today).
- Changing or removing today's `POST /team` owner-sets-password path (kept by the Human's decision); password rules, lockout and the reset flow (plans 789, 790, 801).
- Notifying the removed person.

## Critical Questions
- Q: Removing a person ends refresh sessions at once but their current 15-minute access token still works; accept the tail or check the user on every request? A: accept the up-to-15-minute tail, no per-request user check (Human, 2026-12-02)
- Q: Staff with no email (the email field is required and unique, so they hold a placeholder address): keep the owner-sets-password path? A: keep it as "add without email" (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md "Gaps the report missed" (no invite flow; no session revocation on removal). Decisions: Human 2026-12-02.
- Built A1-A9. The kit check wants a server-auth line for TeamInvite in docs/brain/component-families.md (out of scope; asked as approved: path). Tooltips left off the two invite icon buttons (aria-label only) to avoid a new reuse-copy.tooltip debt. Tests: team-invites 18 pass, business-team pass, test:ci 4105 SUCCESS, build and lint exit 0.
- Added the TeamInvite line under server-auth in docs/brain/component-families.md (approved by advisor, 791-1).
