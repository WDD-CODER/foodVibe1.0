# Plan 802 — The join page an invited staff member opens from the email

Status: draft
Depends-on: 791
Snapshot: 92d6e11d

## Problem Statement

Plan 791 emails a staff invitation with a link `<app address>/join/<token>` and builds the server routes that check the
link (`GET /api/v1/auth/invite/:token`) and accept it (`POST /api/v1/auth/accept-invite`), plus
`UserService.acceptInvite`. No page opens that link yet. This plan adds the page: the invited person sees which
business invited them, chooses a username and a password, accepts the terms, and lands signed in as staff.

## Goals & Success Criteria

**Primary:** a person with a valid invitation link sets their own username and password and enters the business as
staff; an invalid, used, cancelled or expired link shows a clear message instead.

- [auto] `pnpm run test:ci` → exits 0, no `FAILED` line (the join page spec covers: invalid link, expired link, password mismatch, taken username keeps the form open, success calls `acceptInvite` and goes to the dashboard)
- [auto] `pnpm run build` → exits 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] Open `/join/invalidinvalidinvalidinvalidinvali1` signed out → the text "הקישור אינו תקין או שכבר נעשה בו שימוש" is on the page (`e2e/ui/802-1.spec.ts`)
- [human] The owner invites a real email (plan 791), the person opens the email link, sees "הוזמנת להצטרף אל" and the business name, picks a username and password, accepts the terms, lands signed in as staff on the dashboard and sees the same business data as the owner
- [human] The same link opened a second time shows "הקישור אינו תקין או שכבר נעשה בו שימוש"; a link the owner cancelled or replaced by a resend shows the same text
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (the join page when the server cannot be reached shows a readable error)

## Execution Mode
- Parallel: no — runs after plan 791, whose server routes and `acceptInvite` it uses
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/join/join.page.ts
src/app/pages/join/join.page.html
src/app/pages/join/join.page.spec.ts
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
docs/agent/house-style.md
public/assets/data/dictionary.json
e2e/ui/802-1.spec.ts
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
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

- INV-none: preserves — a new page and one recipe text; every rule about who may join and with what role is enforced by the server routes of plan 791, not by this page.

## Reuse Check

- `JoinPage` (`src/app/pages/join/`) — family: form-field — rung: 2 — why: fields are `app-form-field` + `.c-input` with the existing username/password validators in `src/app/core/utils/auth-validation.util.ts` and the sign-up hashing in `auth-crypto.ts`; the terms box copies the sign-up form's terms control in `auth-modal`, no new control. If plan 790's set-new-password page has a reusable password-with-confirmation piece by the time this runs, use it instead of repeating those two fields (note it in `## Execution Notes`).

## Adopt Check

- none — why: no package is added; the page uses the existing form pieces and validators.

## Defaults

- loading-and-error-states — applies — how: the app loader while the invitation loads, a readable message with a link home when the link is invalid or expired, and a readable error with a retry when the server cannot be reached
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of `src/styles.scss` (`$break-phone-max`, `$break-tablet-max`); the page adds no media query of its own (engine classes only)
- disabled-explains-why — exception — why: the submit button is disabled only while the request runs; a form with a missing or wrong field shows its error message instead of a dead button
- row-action-icons — exception — why: the page has no rows or row actions
- empty-state-on-list — exception — why: the page shows no list of records
- app-list-container — exception — why: the page shows no list of records
- leave-and-return — exception — why: a public page entered from an email; no page to return to, and success always goes to the dashboard
- unsaved-changes-on-leave — exception — why: a single-submit public page; nothing worth keeping if the person leaves

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Also confirm plan 791 left `GET /api/v1/auth/invite/:token` (answers `{ businessName, email }`, 404 `INVITE_INVALID`, 410 `INVITE_EXPIRED`), `POST /api/v1/auth/accept-invite` and `UserService.acceptInvite(token, name, password, termsVersion)`. If one is missing, STOP and tell the Human.

## User Stories
- As a new cook, I want to open the link in my email and choose my own username and password so that I can start without calling the owner.
- As a new cook, I want a clear message when my link is old or already used so that I know to ask the owner for a new one.

## Functional Requirements

### Must Have (P0)
- [ ] Public bare route `join/:token`: no app header, no guard; a signed-in visitor still sees the form
- [ ] The page loads the invitation preview, shows the business name and the invited email (read-only), and a form with username, password, confirm password and the terms box
- [ ] Submit hashes the password in the browser exactly as sign-up does, calls `UserService.acceptInvite`, and goes to `/dashboard` on success
- [ ] Invalid, used or cancelled link → `join_invalid`; expired link → `join_expired`; both with a link home

### Should Have (P1)
- [ ] A taken username keeps the form open with the existing `username_taken` message; the invitation stays usable

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-public-form — join page (a new recipe added to `docs/agent/house-style.md` in sub-task A1, Human decision 2026-12-02): a bare public single-form page for a signed-out visitor. Recipe text to add: rule — a public page reached by an emailed or shared link has no app header, one centred `.c-glass-panel` with a title, a short line saying who or what it is for, the form fields through `app-form-field`, one primary button; `built from` — `data: { bare: true }` route, `app-form-field`, `.c-input`, `.c-btn-primary`, `.c-field-error`; `states` — loading (app loader), invalid or expired link (one message and a link home), submitting (button disabled), success (go into the app); `reference` — `src/app/pages/join/`; `existing default` — `loading-and-error-states`; `check` — plan.
- Hebrew RTL, `dir="rtl"`, logical CSS properties only; no scss file (engine classes only, no `styleUrl`). Route is `bare` like `book/:slug`.
- States: loading — the app loader; invalid — `join_invalid` + link home; expired — `join_expired`; server unreachable — `server_error` with a retry; form — title `join_title`, line `join_invited_to` + business name, the invited email read-only, `username`, `password`, `confirm_password`, the terms box, button `join_submit`; submit running — button disabled; success — go to `/dashboard`.
- New keys in `public/assets/data/dictionary.json` (append only): `join_title` "הצטרפות לצוות" · `join_invited_to` "הוזמנת להצטרף אל" · `join_submit` "הצטרף" · `join_invalid` "הקישור אינו תקין או שכבר נעשה בו שימוש" · `join_expired` "פג תוקף ההזמנה. בקש מבעל העסק לשלוח הזמנה חדשה". Reused existing keys: `email`, `username`, `password`, `confirm_password`, `server_error`, `username_taken`, and the sign-up form's terms and password-mismatch keys (the builder reads them in `auth-modal`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Record the page pattern for public single-form pages so the next ones look the same — add the `recipe-public-form` section to `docs/agent/house-style.md` with the text in UI/UX Notes — `docs/agent/house-style.md`
- [x] A2: Open the join page from the emailed link — append the bare route `join/:token` (lazy-loaded, `data: { bare: true }`, no guard) and list the new page in the folder map — `src/app/app.routes.ts`, `src/app/pages/breadcrumbs.md`
- [x] A3: Show the invitation and let the person choose a username and password — `JoinPage` reads the token from the route, loads the preview, shows the states in UI/UX Notes, validates with `validateUsername` / `validatePassword`, checks the two passwords match, hashes with `hashPassword` from `auth-crypto.ts` exactly as sign-up does, calls `UserService.acceptInvite`, and navigates to `/dashboard`; a failure maps `USERNAME_TAKEN` → `username_taken`, `TERMS_NOT_ACCEPTED` → the terms message, `INVITE_INVALID` / `INVITE_EXPIRED` → the matching state, anything else → `server_error`; the page never logs the token — `src/app/pages/join/join.page.ts`, `src/app/pages/join/join.page.html`
- [x] A4: Prove the page states with tests and add the Hebrew texts — spec for invalid, expired, mismatch, taken username, success; the dictionary keys in UI/UX Notes (append only); the `[ui]` spec that opens an invalid link signed out and asserts the quoted text — `src/app/pages/join/join.page.spec.ts`, `public/assets/data/dictionary.json`, `e2e/ui/802-1.spec.ts`

## Technical Considerations
- Dependencies: plan 791 (routes, `UserService.acceptInvite`); `src/app/core/utils/auth-validation.util.ts`, `src/app/core/utils/auth-crypto.ts`, the sign-up form's terms control in `auth-modal`.
- New files needed: `src/app/pages/join/join.page.{ts,html,spec.ts}`, `e2e/ui/802-1.spec.ts`.
- Model changes: none.
- Backend / API: none (uses plan 791's routes).
- Auth and validation: the page is public; the link's token is the credential and goes only to the server. The browser hashes the password before sending, as sign-up does; username and password rules are checked in the browser and again by the server.
- Security surface: the token sits in the URL path; the page never writes it to logs, storage or the console, and uses no third-party scripts or images.
- Data / migration: none.
- Project checks: log-query check included; `breadcrumbs.md` for `src/app/pages/` listed; dictionary append-only; reuse check filled; page recipe named and the new recipe added; Hebrew RTL and logical CSS only.

## Out of Scope
- Plan 791: the invitation model, routes, the team screen list, session ending on removal and `acceptInvite` itself.
- Plan 792: the "sign out of all devices" button.
- Follow-up: letting an already registered person accept an invitation into another business (one email = one account = one business).
- Follow-up: choosing an access level on this page.

## Critical Questions
- Q: The join page fits no house-style recipe; add one or record none? A: add the public-form recipe to `docs/agent/house-style.md` in this plan and use it for the join page (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md "Gaps the report missed" (no invite flow). Decisions: Human 2026-12-02.
- Built: pnpm run build → 0; pnpm run lint → 0 errors; pnpm run test:ci → 0, TOTAL 4138 SUCCESS; kit-checks ok; kit-manifest-check ok; breadcrumbs-check clean.
- `UserService.acceptInvite` hashes the password itself, so the page passes the plain password (same hash as sign-up). The preview call (`GET auth/invite/:token`) is made from the page with HttpClient (UserService is out of scope). No reusable password+confirm piece found from plan 790 (its page hand-rolls both fields), so the two fields are repeated.
- Submit uses `[appDisabledWhy]` (why_busy) instead of `[disabled]` to avoid new kit tooltip debt.
