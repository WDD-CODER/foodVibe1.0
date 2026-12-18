# Plan 948 — People get real names: sign-up and "add team member" take a display name, and prep sheets, loading lists and histories show it

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-40 (findings F-006, F-061)

## Problem Statement

A chef signs up, or adds a kitchen assistant, and the app asks only for a login name. The header, the team list, the daily
prep sheet ("סומן על ידי rdrs_cook · 19:40") and the event history all show that login name, never "נועם ברלב" or
"מיכל סגל". Findings: `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-006.md` (Minor; seen by the private chef,
the restaurant and the caterer) and `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-061.md` (Minor; catering).

Cause found in the code: the user record (`server/models/user.model.js`) has `name` (the unique login name) and no other
name; `POST /auth/signup` and `POST /business/team` read only `name`; every server stamp comes from `actorOf(req)`
(`server/utils/actor.js`), which returns `req.user.name`, the login name, read from the access token. The loading list
(`src/app/pages/menu-intelligence/components/loading-list/`) keeps `{ key, at, by, byName }` on `siteLogistics.loaded` and
shows only "נטענו 1 מתוך 6": the stored name and time are never drawn (F-061: "the data exists but is never shown").

Fix in one line: one optional "display name" (up to 60 characters) on the user, typed at sign-up and in "add team member",
carried in the access token, used by `actorOf` as the name of every new stamp (falling back to the login name), shown in the
header and the team list, and drawn under each loaded row of the loading list as "נטען על ידי {name} · {time}".

## Goals & Success Criteria

Goal: a person can be called by her real name everywhere the app names who did something; the loading list says who loaded each item and when. Findings: [F-006](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-006.md), [F-061](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-061.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/display-name.test.js`) → all tests pass on the in-memory database: sign-up with `displayName` "נועם ברלב" answers 201 and the user in the answer has `displayName: 'נועם ברלב'`; sign-up with no `displayName` answers 201 and the answer has no `displayName` key; a 61-character `displayName` answers 400 `INVALID_DISPLAY_NAME` and writes no user; an owner adding staff `rdct_michal` with `displayName` "מיכל סגל" gets a 201 team row with `displayName: 'מיכל סגל'` and `GET /api/v1/business/team` lists it; `PUT /api/v1/events/:id/loading` `{ key: 'chafing', loaded: true }` made with a token whose `name` is `rdct_michal` and `displayName` is "מיכל סגל" stores `siteLogistics.loaded[0].byName === 'מיכל סגל'`; the same call with a token that has no `displayName` stores `byName === 'rdct_michal'`; a daily-prep done tick made with a token that has no `displayName` still stamps the login name in `done.byName` (same test file, same route as the daily-prep tests use).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts` → passes with new cases: a row in `siteLogistics.loaded` with `byName: 'מיכל סגל'` shows `loading_loaded_by` with that name and its Israel time under the item; a row not loaded shows no such line; a stamp with an empty `byName` shows no line.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/settings/components/team-add-modal/team-add-modal.component.spec.ts` → passes with new cases: the form has a "שם מלא" box (`team-display-name`), its text is sent as `displayName` by `addStaff`, an empty box sends no `displayName`, and a text of 61 characters is cut by `maxlength` 60.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/user.service.spec.ts` → passes with a new case: `signup({ name, email, displayName: 'נועם ברלב' }, …)` posts `displayName: 'נועם ברלב'` and a sign-up without it posts no `displayName` key.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Sign-up card (signed out, `/welcome`) · open "הרשמה": between "שם משתמש" and "שם העסק" there is a box "שם מלא (לא חובה)"; type "נועם ברלב" and sign up · the top bar shows "נועם ברלב" instead of the login name.
- [human] Settings, tab "צוות" · "הוסף בלי אימייל", type login name `rdpc_cook`, "שם מלא" "יובל ממן", a password, add · the team row shows "יובל ממן" with `rdpc_cook` small beneath it.
- [human] Event page of a catering event, "רשימת העמסה" · tick "שפינג דיש" · the row shows "נטען על ידי <the ticker's name> · <hh:mm>" and the header still says "נטענו 1 מתוך 6".

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers C-40. New check row F-006: Settings "צוות" → "הוסף בלי אימייל", login name `rdpc_cook`, "שם מלא" "יובל ממן" → the team row reads "יובל ממן" and the daily prep sheet ticked by that user says "סומן על ידי יובל ממן · <hh:mm>". New check row F-061: staff user ticks "שפינג דיש" in "רשימת העמסה" of a catering event, owner reopens the same list → the row reads "נטען על ידי מיכל סגל · <hh:mm>" and the header "נטענו 1 מתוך 6".

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

Open plans that share one or two files with this one, each in a different place of the file, so no hard dependency: 917, 921 and 932 (`server/routes/business.js`), 919 (the header template), 938 (the loading list template and spec), 943 (the user service and its spec). Plan 952 depends on this plan (it edits the user model, `server/routes/auth.js` and `server/routes/business.js` too).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/models/user.model.js
server/utils/username.js
server/utils/actor.js
server/routes/auth.js
server/routes/business.js
server/test/display-name.test.js
src/app/core/models/user.model.ts
src/app/core/services/user.service.ts
src/app/core/services/user.service.spec.ts
src/app/core/components/auth-modal/auth-modal.component.ts
src/app/core/components/auth-modal/auth-modal.component.html
src/app/core/components/header/header.component.html
src/app/pages/settings/services/team.service.ts
src/app/pages/settings/components/team-add-modal/team-add-modal.component.ts
src/app/pages/settings/components/team-add-modal/team-add-modal.component.html
src/app/pages/settings/components/team-add-modal/team-add-modal.component.spec.ts
src/app/pages/settings/components/team-tab/team-tab.component.html
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.ts
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.html
src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts
server/test/release-removed-staff-names.test.js
src/app/core/components/must-change-password-gate/must-change-password-gate.component.spec.ts
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/assistant-run-data.service.spec.ts
src/app/core/services/business.service.spec.ts
src/app/core/services/front-desk-badge.service.spec.ts
src/app/core/services/inbox-badge.service.spec.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/menu-import-data.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/offline-sync.service.spec.ts
src/app/core/services/open-balance-badge.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/prep-sheet.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/signed-out-redirect.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/terms.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
src/app/pages/settings/components/team-invite-modal/team-invite-modal.component.spec.ts
src/app/pages/settings/components/team-tab/team-tab.component.spec.ts
docs/workflow-kit/manifest.json
scripts/test-server.mjs
shared/auth-error-codes.json
src/app/core/utils/auth-messages.util.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `displayName` is only a label: no permission, no scoping and no business lookup reads it; the token is still signed by the server and `actorOf` still takes the user id from the token.
- INV-4: preserves — the stored user is a mongoose model (not a `shared/schemas` entity); the stamps that carry the name (`byName`) keep their existing Zod limits, and `displayName` is cut to 60 characters before it is used, below the 80 and 120 limits of those stamps.

## Reuse Check

- none — the field is added to the existing user record, token, sign-up card, team popup, team list and loading list; the hint line under a loaded row reuses the existing `loading-hint` class and the same time format as `daily_prep_done_by`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — applies — how: the add-team-member popup already asks before closing with typed text (modal-shell `hasChanges`); the new box is counted in `hasChanges_`
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: the team list and the loading list keep their existing empty states
- loading-and-error-states — exception — why: no new load; the existing save and error messages of sign-up and the popup are unchanged
- hints-in-tooltips — exception — why: the new box needs no hint; its label says what it is
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no button is disabled by this plan; the popup's existing save reason is unchanged
- house-keyboard-focus — exception — why: the new boxes are native inputs in the existing tab order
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
- As a chef, I want to type my own name when I sign up so that the team and my history say "נועם ברלב" and not a login name.
- As an owner, I want to give each kitchen assistant a real name when I add her so that prep sheets and lists say who did what.
- As a logistics coordinator, I want the loading list to say who loaded each item and when so that I can ask the right person.

## Functional Requirements

### Must Have (P0)
- [ ] Sign-up and "add team member" take an optional display name (trimmed, 1 to 60 characters); a longer one is refused with `INVALID_DISPLAY_NAME` before any write.
- [ ] The access token and the user object the server hands the browser carry `displayName` when it is set; `actorOf` returns `displayName` (else the login name) as the stamp name.
- [ ] The header and the team list show the display name first; the login name stays visible small beneath it in the team list.
- [ ] The loading list shows "נטען על ידי {name} · {time}" under every loaded row.

### Should Have (P1)
- [ ] The team popup counts the new box in its "unsaved changes" check.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one optional box on two existing forms and one hint line on an existing list.
- New dictionary keys (append-only): `display_name` "שם מלא (לא חובה)", `team_display_name` "שם מלא", `loading_loaded_by` "נטען על ידי {name} · {time}".
- Sign-up card: the box sits right after "שם משתמש", `autocomplete="name"`, `maxlength="60"`. Team popup: after the login-name box. Team list row: display name as the main text (`team-name`), login name as a small second line (`team-login`), logical CSS only, existing `c-ellipsis`.
- The loaded-by line reuses `loading-hint`; time is Asia/Jerusalem `HH:mm`, with `DD/MM HH:mm` when the tick was not today (same rule as `daily_prep_done_by`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Store an optional real name on every user and check it in one place — add `displayName` (String, trimmed, no default) to the user model and `cleanDisplayName(value)` to the username helper (returns the trimmed string, `null` for empty or non-string, throws nothing; a caller refuses a value longer than 60) — server/models/user.model.js, server/utils/username.js
- [x] A2: Let sign-up and the team form save the real name — `POST /auth/signup` and `POST /business/team` read `displayName`, answer 400 `INVALID_DISPLAY_NAME` when longer than 60, store it when present; `toTeamRow` and the team list select carry it — server/routes/auth.js, server/routes/business.js
- [x] A3: Make every new stamp use the real name — `signAccess` adds `displayName` to the token payload only when set, `toPublicUser` returns it, `actorOf` returns `name: req.user.displayName || req.user.name` — server/routes/auth.js, server/utils/actor.js
- [x] A4: Prove the server side with the finding's own names — cases of the first Done-when item (sign-up, 61 characters, team add and list, loading tick with and without a real name, daily-prep stamp unchanged) — server/test/display-name.test.js
- [x] A5: Add the "שם מלא" box to sign-up and carry it to the server — box after the login name, sent by `signup` as `displayName` only when not blank; `User` gets `displayName?` — src/app/core/models/user.model.ts, src/app/core/services/user.service.ts, src/app/core/services/user.service.spec.ts, src/app/core/components/auth-modal/auth-modal.component.ts, src/app/core/components/auth-modal/auth-modal.component.html, public/assets/data/dictionary.json
- [x] A6: Add the box to "add team member" and show real names in the team list and top bar — popup box `team-display-name` (counted in `hasChanges_`), `addStaff(name, password, displayName?)`, `TeamMember.displayName?`, the list row and the header show `displayName || name` — src/app/pages/settings/services/team.service.ts, src/app/pages/settings/components/team-add-modal/team-add-modal.component.ts, src/app/pages/settings/components/team-add-modal/team-add-modal.component.html, src/app/pages/settings/components/team-add-modal/team-add-modal.component.spec.ts, src/app/pages/settings/components/team-tab/team-tab.component.html, src/app/core/components/header/header.component.html
- [x] A7: Show who loaded each item and when on the loading list — `loadedByText(key)` builds the line from the stored `byName` and `at`, drawn as `<small class="loading-hint">` under a loaded row; cases of the second Done-when item — src/app/pages/menu-intelligence/components/loading-list/loading-list.component.ts, src/app/pages/menu-intelligence/components/loading-list/loading-list.component.html, src/app/pages/menu-intelligence/components/loading-list/loading-list.component.spec.ts, public/assets/data/dictionary.json

## Technical Considerations
- Backend / API: two existing routes read one more optional field; one existing list answer carries it; no new route.
- Auth and security surface: `displayName` is free text typed by the person; it is stored as plain text, cut to 60, never used for lookup, uniqueness or permission, and rendered only through Angular text binding. A person can name herself like someone else; the login name stays the identity (shown beside it in the team list).
- Validation: `cleanDisplayName` is the one rule (string, trimmed, 1 to 60); the same limit is the `maxlength` of both boxes.
- Data / migration: none; the field is optional, only new sign-ups and new team members get it, old users and old stamps keep the login name. Code-only fix; no stored data is changed, so no hold.
- Existing stamps keep the login name they were written with (stamps are history, not rewritten).

## Out of Scope
- Editing a display name after sign-up or after the member was added (a later plan; the test accounts are disposable).
- A job title per person (kitchen assistant, waitress): F-006's second ask; the cause's fix direction is the display name only.
- The accept-invite page (`/join/:token`): it keeps asking only for a login name.
- Rewriting old stamps (`byName` already stored as login names).

## Critical Questions
- Q: Is the real name required at sign-up? A: decided by Planner (recommended): no, optional; nobody is blocked and the login name is the fallback everywhere.
- Q: Which name do old stamps and old users show? A: decided by Planner (recommended): the login name they were written with; no migration.
- Q: Does the token carry the name or is it looked up per stamp? A: decided by Planner (recommended): the token carries it (no extra read per write); a name typed at sign-up is in the token from the first request, and a later edit is out of scope.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-40, findings F-006 and F-061.
- behaviour: the display name is optional on both forms and is cut to 60 characters (server refuses longer, box stops at 60).
- behaviour: with no display name every screen and stamp shows the login name exactly as today.
- behaviour: the team list shows the display name first and the login name small beneath it so two people with the same real name can be told apart.
- behaviour: the loaded-by line shows only when the stored `byName` is not empty; the time is Asia/Jerusalem and gets a date when the tick was not today.
- behaviour: no job title is added (display name only).
- size: 20 files (1 new, 19 changed) — larger than the usual 8 because one name must go through the user record, the token, two forms, two lists and the loading list; one cause, two findings.
- round 2 (fresh builder, from base 7fa7141): re-implemented A1–A7 and the approved `scripts/test-server.mjs` change (answer 948-1: a focused list over 4000 characters runs the whole suite through `full()`).
- evidence: `vitest run test/display-name.test.js` + business-team, auth-business, events-loading, daily-prep, release-removed-staff-names, loading-list → exit 0, 7 files, 81 tests passed.
- evidence: `ng test` loading-list, team-add-modal, user.service, team-tab → exit 0, TOTAL: 85 SUCCESS; auth-modal + header → exit 0, TOTAL: 64 SUCCESS.
- evidence: `pnpm run build` → exit 0.
- gate-1 failure reproduced: `vitest run test/auth-messages.test.js` → 1 failed, "lists every error code written in server/routes/auth.js … to include 'INVALID_DISPLAY_NAME'". The Done-when needs sign-up to answer `INVALID_DISPLAY_NAME`, so the code must be added to `shared/auth-error-codes.json` and, for the app spec that pairs every shared code with a message, to `KEY_OF_CODE` in `src/app/core/utils/auth-messages.util.ts`. Both are outside this plan's scope: asked as `approved:` (ESCALATE).
- round 2 resume (answer 948-2, approved by the Human): `INVALID_DISPLAY_NAME` added to `shared/auth-error-codes.json`, mapped in `KEY_OF_CODE` to a new dictionary key `display_name_too_long` "שם מלא עד 60 תווים".
- evidence: `vitest run test/auth-messages.test.js test/display-name.test.js` → exit 0, 2 files, 20 tests passed; `ng test --include=auth-messages.util.spec.ts` → exit 0, TOTAL: 11 SUCCESS.
