# Plan 801 — Owner and admin password reset actions

Status: draft
Depends-on: 789
Snapshot: 10f1788c

## Problem Statement

Staff have no real email (the server stores `<id>@staff.foodvibe.invalid`), so a cook who forgets his password cannot use the emailed link. Plan 789 adds the server routes for the other two cases, but no screen calls them: `PUT /api/v1/business/team/:userId/password` (the owner sets a staff member's password) and `POST /api/v1/admin/users/:userId/reset-link` (the platform admin sends an owner a reset link). This plan adds the two buttons: a key button on each staff row of the team screen, and a "send reset link" button on each owner row of the admin users list. The self-service screens are plan 790.

Passwords are hashed in the browser exactly as add-staff does: `hashPassword(plain)` in `src/app/core/utils/auth-crypto.ts` returns `saltHex:hashHex`; `addStaff` in `team.service.ts` sends it and the server stores it as it is. The reset sends the same string. The password stays as set, with no forced change at next login (Human, 2026-12-02).

## Goals & Success Criteria

**Primary:** an owner gives a cook a new password in one inline form; the platform admin sends an owner a reset link from the users list.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in the team service, team tab, admin service and user-management specs.
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/801-1.spec.ts`: signed in as the QA owner on Settings → Team (the spec first adds one staff member through `POST /api/v1/business/team` as setup), press the key icon on that staff row, type a valid new password, press "שמור" → the toast "הסיסמה של חבר הצוות עודכנה" shows.
- [human] The platform admin presses "שלח קישור לאיפוס סיסמה" on an owner row (needs plan 789's Brevo setup done): the toast "הקישור נשלח לאימייל של הבעלים" shows, the owner receives the email, and the admin never sees the link.
- [human] Look (defaults `house-tooltip`, `tooltip-tap-dismiss`): hover the key icon on a staff row and the "איפוס סיסמה" tooltip appears in the shared tooltip box, fully inside the screen, also when reached with Tab; on a touch screen a tap shows it and a tap elsewhere hides it. The same for the admin button. A cook whose password was reset can sign in with it, and his old session in another browser is signed out within 15 minutes.

## Execution Mode
- Parallel: yes — shares files with open plans, listed under Technical Considerations; all of their edits are additive.
- Concurrent plans: 707 (team-tab), 714 (user-management)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/settings/components/team-tab/**
src/app/pages/settings/services/team.service.ts
src/app/pages/settings/services/team.service.spec.ts
src/app/core/services/user-admin.service.ts
src/app/core/services/user-admin.service.spec.ts
src/app/pages/metadata-manager/components/user-management/**
src/app/app.config.ts
public/assets/data/dictionary.json
e2e/ui/801-1.spec.ts
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
src/app/pages/settings/settings.page.spec.ts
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

- INV-1: preserves — the team call carries only the staff user id; the server scopes it to the owner's token business and `ownerOnly`; the admin call sits behind the platform admin check on the server; the browser never names a business.
- INV-3: preserves — the admin users list gains one button that calls one server route; no rename or cascade runs from the browser and no write loops over documents.

## Reuse Check

- Team-row key button and admin-row button — family: chip — rung: 1 — why: existing `c-icon-btn` and `c-btn-ghost` with `[appTooltip]`; no new `.c-*` class and no new component.
- Inline reset form in the team tab — family: form-field — rung: 1 — why: reuses the add-staff form's markup and classes with one password field.

## Adopt Check

- none — why: no npm package is added.

## Defaults

- house-tooltip — applies — how: the key icon on a staff row and the "send reset link" button on an admin row use `[appTooltip]` with an `aria-label`, never the browser title.
- tooltip-tap-dismiss — applies — how: the shared `[appTooltip]` directive (src/app/shared/tooltip/) already shows on tap and hides on a tap elsewhere; the new buttons use it and add no tooltip code.
- disabled-explains-why — exception — why: the only disabled state is the save or send button while its own request runs; invalid input shows a field error instead of a disabled button.
- row-action-icons — exception — why: the key button is one extra `c-icon-btn` beside the existing remove button; the row's existing edit and remove actions are not changed.
- loading-and-error-states — exception — why: no data is loaded; each action shows a toast on success or failure.
- empty-state-on-list — exception — why: no list is built; the lists already have their own empty states.
- app-list-container — exception — why: no list is built; two buttons are added to rows of existing lists.
- one-breakpoint-set — exception — why: no new media query; the inline form reuses the add-staff form's styles.
- unsaved-changes-on-leave — exception — why: the inline form holds one throw-away password; cancel discards it and nothing worth asking about is lost.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `addStaff` and `TEAM_URL` in `team.service.ts`, `hashPassword` in `auth-crypto.ts`, `validatePassword` in `auth-validation.util.ts`, `UserAdminService` and `AdminUser` (`businessRole`, `email`), the routes of plan 789.

## User Stories
- As a chef who owns a kitchen, I want to give one of my cooks a new password from the team screen so that a cook who forgot his password is back at the stove the same minute.
- As a chef whose email never arrived, I want the platform admin to send me a fresh link so that I am not locked out for good.

## Functional Requirements

### Must Have (P0)
- [ ] A key button on each staff row of the team screen with an inline new-password form.
- [ ] A "send reset link" button on each owner row (with a real email) of the admin users list.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no new page; two buttons on existing screens (the team tab in Settings, the users list of the platform admin).
- Team screen: on every staff row (not the owner row) a key icon button (`aria-label` and tooltip "איפוס סיסמה", hint `team_reset_password_hint`) opens the same inline form block the add-staff form uses, with one field "סיסמה חדשה" and "שמור" / "ביטול". The owner tells the cook the password in person; there is no email for staff.
- Admin users list: on rows whose role is owner and whose email is real, a ghost button "שלח קישור לאיפוס סיסמה". Rows with the placeholder email do not show it.
- Phone: the inline form stays one column. RTL; logical CSS properties only.
- Dictionary keys to append to `public/assets/data/dictionary.json` (the builder first greps each and reuses an existing key; existing and reused: `new_password` if plan 790 has landed, else added here; `cancel`, `save`, `saving`, `server_error`, `password_required`, `password_too_short`, `password_needs_letter_and_number`, `password_matches_username`):
  - `new_password` — "סיסמה חדשה" (only if absent)
  - `team_reset_password` — "איפוס סיסמה"
  - `team_reset_password_done` — "הסיסמה של חבר הצוות עודכנה"
  - `team_reset_password_hint` — "חבר הצוות יתנתק מכל המכשירים וייכנס עם הסיסמה החדשה"
  - `admin_send_reset_link` — "שלח קישור לאיפוס סיסמה"
  - `admin_reset_link_sent` — "הקישור נשלח לאימייל של הבעלים"
  - `admin_reset_link_failed` — "שליחת האימייל נכשלה, נסו שוב"

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the owner give a staff member a new password from the team screen — `TeamService.resetStaffPassword(userId, plain): Promise<{ ok: boolean; errorKey?: string }>` hashes with `hashPassword` (same as `addStaff`), calls `PUT ${TEAM_URL}/${userId}/password` with `{ password }`, shows `team_reset_password_done` as a success toast and returns `{ ok: true }`; returns `{ ok: false, errorKey: 'server_error' }` for any 400, 404 or network failure (the password is checked in the browser before sending, so a 400 means a bug, not user input). In the team tab each staff row (not the owner row) gets a `c-icon-btn` with the `key-round` icon, `aria-label` and `[appTooltip]` "איפוס סיסמה"; pressing it opens the inline form block (same markup and classes as the add form: one password field `new_password`, `autocomplete="new-password"`, validated with `validatePassword(password, member.name, '')`, "שמור" and "ביטול"); one row's form open at a time; cancel closes with nothing sent; success closes it and the list is unchanged. Register `KeyRound` in `src/app/app.config.ts` and check `pnpm run lint:icons`. Specs extended. — `src/app/pages/settings/components/team-tab/**`, `src/app/pages/settings/services/team.service.ts`, `src/app/pages/settings/services/team.service.spec.ts`, `src/app/app.config.ts`.
- [x] A2: Let the platform admin send an owner a reset link from the users list — `UserAdminService.sendResetLink(userId): Observable<{ ok: boolean }>` (`POST API.admin('users/<id>/reset-link')`); in the user-management list a ghost button "שלח קישור לאיפוס סיסמה" with `[appTooltip]` on rows where `businessRole === 'owner'` and the email does not end with `@staff.foodvibe.invalid`; success toast `admin_reset_link_sent`; a 429 or 502 shows `admin_reset_link_failed`; the button is busy while its own request runs. Specs extended. — `src/app/core/services/user-admin.service.ts`, `src/app/core/services/user-admin.service.spec.ts`, `src/app/pages/metadata-manager/components/user-management/**`.
- [x] A3: Add the new words and the browser check — append the dictionary keys listed under UI/UX Notes to `public/assets/data/dictionary.json` (reuse an existing key when one has the same text); write `e2e/ui/801-1.spec.ts` for the `[ui]` item (signs in with the existing `signInQa` helper). — `public/assets/data/dictionary.json`, `e2e/ui/801-1.spec.ts`.

## Technical Considerations
- Dependencies: plan 789 (the two routes). Plan 791 (staff invitation) edits the team screen after this plan.
- New files needed: `e2e/ui/801-1.spec.ts`.
- Model changes: none (`AdminUser` already carries `email` and `businessRole`).
- Backend / API: none (calls the routes of plan 789).
- Auth and validation: the team call needs the owner's token, the admin call the platform admin's; the new password is validated in the browser with `validatePassword` before it is hashed and sent.
- Security surface: the plain password never leaves the browser (`hashPassword` first) and is not logged; the admin screen never receives the link.
- Data / migration: none.
- Project checks: Reuse Check done above; dictionary keys named; `KeyRound` registered in `src/app/app.config.ts`; `[ui]` spec in `e2e/ui/**`; log-query and build items present. Open plans sharing files (additive edits): 707 (`team-tab`), 714 (`user-management`); many plans append to `dictionary.json`; sibling plan 790 shares only `dictionary.json`; plan 791 edits the team tab after this one.

## Out of Scope
- The server routes, mail service and session ending: plan 789.
- The forgot-password link, request form and set-new-password page: plan 790.
- Staff invitation by email: plan 791.
- Follow-up: forced password change at next login; a signed-in "change my password" screen.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-03. Decisions: Human 2026-12-02.
- Evidence: `pnpm run build` → 0; `pnpm run lint` → 0 errors; `pnpm run lint:icons` → 0 (130 icons); `pnpm run test:ci` → 4093 SUCCESS (first run: my 2 new team.service cases failed because PBKDF2 outran a setTimeout tick; fixed by polling for the PUT).
- `[ui]` item 801-1: spec written, not run (no app or QA login in this folder).
- Added a `team-hint` rule and a full-width `.c-list-row > .team-form` grid rule in team-tab.component.scss; the team-tab spec adds `KeyRound` to the icon pick locally (src/testing/test-lucide-icons.ts is out of scope).
