# Plan 932 — Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-20 (findings F-012, F-022) with decision Q-N1

## Problem Statement

A new client picks the kind of business at sign-up and then cannot use the tools of that kind, and cannot open her own front-desk page. Findings:
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-012.md` and `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-022.md`.

- F-012 (Major): signed up as "מסעדה", the business gets the default four modules (events, event logistics, front desk, AI create): the top menu shows
  "תפריטי אירוע" and an events funnel, there is no "תפריט המסעדה", and typing `/restaurant-menu` or `/daily-prep` silently lands on `/dashboard`.
  A catering sign-up gets the same four and lacks `menu_design` and `monthly_plan`. Only the platform admin could switch the kind's set on. Cause:
  `createBusinessFor` in `server/services/business.js` stores `businessKind` and never `modules` (plan 798 made the kind "stored only"), and `moduleGuard`
  (`src/app/core/guards/module.guard.ts`) sends a closed page to `/dashboard` without a word.
- F-022 (Minor): the front-desk status card says "טיוטה — הקישור עוד לא פעיל" and "הסטטוס משתנה רק על ידי צוות FoodVibe": the owner has no switch and no way to ask;
  the stranger's page `/book/<slug>` says "לא מקבלים בקשות דרך הדף הזה כרגע". The status is a server-only field (`PROFILE_SERVER_FIELDS`) written only by
  `PUT /api/v1/admin/businesses/:id/front-desk`.
- Decision Q-N1 (Dandan, 2026-12-16, `FINAL/01-bugs.md` section 4): the owner switches the front-desk page on herself with one switch in settings; the admin gate stays only
  for the AI picture module.

## Goals & Success Criteria

Goal: a business that signs up as a restaurant, a caterer, a private chef or a combined business starts with the tools of that kind, a page the business does not have says so and who to ask, and the owner turns her front-desk page on or off with one switch in the front-desk settings. Findings: [F-012](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-012.md), [F-022](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-022.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/business-kind.test.js` and `server/test/front-desk-owner-status.test.js`) → all tests pass on the in-memory database: a sign-up with `businessKind` `restaurant` stores `modules` `['frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan']` (no `events`, no `event_logistics`); `catering` stores `['events', 'event_logistics', 'frontdesk', 'ai_create', 'menu_design', 'monthly_plan']`; `private_chef` stores the four defaults; `combined` stores the union of the three kinds; a sign-up with no kind stores no `modules` and no `businessKind`; `PUT /api/v1/business/kind` still never writes `modules`; the owner's `PUT /api/v1/business/front-desk/status` `{ "status": "active" }` on a `draft` profile answers 200 `{ "status": "active" }`, the public profile of its slug then answers `available: true`, and one `statusHistory` row `{ from: 'draft', to: 'active', by, byName, at }` is kept; `{ "status": "draft" }` turns it off again (the public route answers 404 or `available: false` as before); a `pilot` page switched off becomes `draft`; a `suspended` page answers 409 `STATUS_SUSPENDED` and stays suspended; staff answer 403; no profile answers 404 `NO_PROFILE`; a body with another key, another status (`pilot`, `suspended`) or an extra field answers 400 `BAD_REQUEST_INPUT`; the platform admin's `PUT /api/v1/admin/businesses/:id/front-desk` is unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/guards/module.guard.spec.ts` → passes with new cases: a closed module sends the user to `/dashboard` and shows the message "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe." once; an open module shows no message.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/front-desk-profile-data.service.spec.ts` → passes with new cases: `setStatus(true)` puts `{ status: 'active' }` and the stored profile then reads `active`, `setStatus(false)` puts `{ status: 'draft' }`; a 409 `STATUS_SUSPENDED` answers `{ ok: false, code: 'STATUS_SUSPENDED' }` and the profile is unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts` → passes with new cases: the status card shows a switch that is off for `draft`, on for `pilot` and `active`; the owner's click on it calls `setStatus(true)` and shows "הדף פעיל. אפשר לשלוח את הקישור ללקוחות."; staff see it disabled with the reason "אין הרשאה לשנות את זה"; a `suspended` page shows it disabled with the reason "הדף הושהה על ידי צוות FoodVibe. לחזרה פנו אליהם."; the old line "הסטטוס משתנה רק על ידי צוות FoodVibe" is gone.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Welcome page, "פתיחת חשבון", kind "מסעדה" · finish the sign-up · the top menu shows "תפריט המסעדה" and `/restaurant-menu` opens; no event funnel is shown on the dashboard.
- [human] A business without the monthly plan · type `/monthly-plan` in the address bar · the app returns to the dashboard and a message says the page is not open for this business and to ask the FoodVibe team.
- [human] `/frontdesk/settings` of a business with a created front-desk page in "טיוטה" · press the switch in the card "סטטוס" · the card says "פעיל" and the public link `/book/<slug>` opens the request form; press the switch again · the card says "טיוטה" and the link answers "לא מקבלים בקשות דרך הדף הזה כרגע".
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the status switch in the card "סטטוס").
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the status switch for staff and for a suspended page).
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (the status switch).

Proved later by (Phase 3, run by the loop, not the builder): kept script rs-d01 (truth section 1.1: a restaurant sign-up shows the front desk, AI create, dish analysis and the monthly plan, and "תפריט המסעדה" opens without the platform admin's help), kept script pc-d04 (step 1: the owner sets the public page address and switches the page on herself, then the stranger's `/book/noam-chef` form opens); catering sign-up row CT-D01-01 (the kind's own tools `menu_design` and `monthly_plan` are on after sign-up).

## Execution Mode
- Parallel: yes
- Concurrent plans: none known to write the same lines (see Execution Notes).
- Isolated DB: no
- Stored data: no hold. Only a business created after this plan gets its kind's `modules` at sign-up; no existing business changes (no migration, no backfill, no fallback in `modulesOf`), and the new `statusHistory` on a front-desk profile is an optional field that only later switches write. Why code-only and not a fallback: a fallback in `modulesOf` would change the tools of every existing business that already has a kind, including the businesses of the running big check.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/services/business.js
server/routes/business.js
server/test/business-kind.test.js
server/test/front-desk-owner-status.test.js
server/breadcrumbs.md
shared/schemas/entities/front-desk-profile.schema.ts
src/app/core/guards/module.guard.ts
src/app/core/guards/module.guard.spec.ts
src/app/core/services/front-desk-profile-data.service.ts
src/app/core/services/front-desk-profile-data.service.spec.ts
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html
src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts
server/test/admin-business-delete.test.js
server/test/admin-platform.test.js
server/test/daily-prep.test.js
server/test/event-quotes.test.js
server/test/frontdesk-runs.test.js
server/test/invoice-memory.test.js
server/test/prep-sheets.test.js
server/test/restaurant-registry.test.js
docs/workflow-kit/manifest.json
src/app/pages/diagnosis/diagnosis.guard.spec.ts
src/app/pages/monthly-plan/monthly-plan.guard.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new route lives in `server/routes/business.js`, is owner-only (`editFrontDesk` through `assertCan`, staff 403) and reads and writes only the profile of the business in the signed token (`scopeFilter(req)`); the platform admin's route and its gate are unchanged.
- INV-2: preserves — `createBusinessFor` still gives the new business its own copy of the shared catalog; it only adds the kind's `modules` list to that business's own document.
- INV-4: preserves — the new `statusHistory` field is declared once in `shared/schemas/entities/front-desk-profile.schema.ts`, added to the server-only fields, and the stored profile is checked with `checkStoredDoc` before the write.
- INV-7: preserves — no booking, table or table-engine code is touched; switching the page on only lets the public form reach the same `server/routes/public.js` paths as today.
- INV-none: preserves — no other invariant is touched.

## Reuse Check

- none — the sign-up change uses the existing `modulesForKind` table (`shared/schemas/modules-pure.ts`, family modules-registry); the new owner route copies the shape of the plan 734 route `PUT /business/front-desk/assistant-level` in the same file (family table-service is not involved); the client method `setStatus` sits beside `setAssistantLevel` in `front-desk-profile-data.service.ts`; the switch is the shared chip toggle already used by the assistant level choice (`c-chip c-chip--toggle`, family chip) inside the existing status card; the guard message goes through the existing `UserMsgService`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the switch saves by its own call and is not part of the settings draft
- confirm-destructive-action — exception — why: switching a page on or off deletes nothing
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: the page's own loading and failed states are unchanged; a failed switch shows the standard save_failed toast
- hints-in-tooltips — applies — how: the explanation of the switch is a shared appTooltip text on the switch, not text on the card
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — applies — how: the switch uses appDisabledWhy with the reason for staff, a running save and a suspended page
- house-keyboard-focus — applies — how: the switch is a native checkbox inside the shared toggle chip, so Tab and Space reach and press it like the assistant-level choice
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — applies — how: appTooltip on the switch
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a restaurant owner who just signed up, I want my restaurant's tools open so that I can start working without asking anyone.
- As an owner, I want to switch my front-desk page on and off myself so that I decide when guests can send me requests.
- As a user who types the address of a page my business does not have, I want to be told so and who to ask, not to be thrown back to the dashboard in silence.

## Functional Requirements

### Must Have (P0)
- [ ] A business created at sign-up with a kind stores that kind's module list (`modulesForKind`); a sign-up with no kind stores none; the owner's later kind change (`PUT /business/kind`) still never writes `modules`.
- [ ] `PUT /api/v1/business/front-desk/status { status: 'active' | 'draft' }` for the owner: draft or suspended-free pages only (see below), one history row per change, validated with the profile schema.
- [ ] The status card of `/frontdesk/settings` has one switch; a closed page (module off) shows the message and who to ask.
- [ ] A page of a module the business does not have shows "הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe." once, and still goes to the dashboard.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page and no new frame: the existing card "סטטוס" of `/frontdesk/settings` gets one switch (the shared toggle chip, like the assistant-level choice); the guard message uses the standard toast.
- New dictionary keys (append to `public/assets/data/dictionary.json`; the old `fd_status_admin` stays, unused):
  `fd_status_switch_label` = `הדף מקבל בקשות`;
  `fd_status_switch_hint` = `כשהדף פעיל, כל מי שיש לו את הקישור יכול לשלוח לכם בקשה. כשהוא כבוי הקישור לא מקבל בקשות.`;
  `fd_status_saved_on` = `הדף פעיל. אפשר לשלוח את הקישור ללקוחות.`;
  `fd_status_saved_off` = `הדף כבוי. הקישור לא מקבל בקשות.`;
  `fd_status_suspended_why` = `הדף הושהה על ידי צוות FoodVibe. לחזרה פנו אליהם.`;
  `module_closed_page` = `הדף הזה לא פתוח בעסק שלך. לפתיחה פנו לצוות FoodVibe.`.
- The hint of the switch sits in the shared tooltip (`appTooltip`) on the switch; the reason a switch is disabled uses `appDisabledWhy` (existing keys `why_not_allowed`, `why_busy`).
- Security surface: one new owner-only write route (the same permission gate and business scope as the assistant-level route); the status `suspended` stays out of the owner's reach; logs carry the event name and the two statuses only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give a new business the tools of the kind it chose at sign-up — `createBusinessFor` adds `modules: modulesForKind(businessKind)` to the new document when a kind is given (none otherwise); update the two sign-up tests that said "stores no modules" and add the four kinds with their lists; keep the kind-change tests as they are; mention the change in the breadcrumbs row of the kind route — server/services/business.js, server/test/business-kind.test.js, server/breadcrumbs.md
- [x] A2: Let the owner switch her front-desk page on and off with one call — new `PUT /business/front-desk/status` next to the assistant-level route: body exactly `{ status: 'active' | 'draft' }`, `requireModule('frontdesk')`, `editFrontDesk`, 409 `STATUS_SUSPENDED` for a suspended page, 404 `NO_PROFILE`, 400 `BAD_REQUEST_INPUT`; keeps one `statusHistory` row (`at`, `by`, `byName`, `from`, `to`) with the same cap of 50; optional `statusHistory` in the profile schema and in the server-only fields; new server test file for every case of the Done-when — server/routes/business.js, shared/schemas/entities/front-desk-profile.schema.ts, server/test/front-desk-owner-status.test.js
- [x] A3: Add the owner's status call to the profile data service — `setStatus(on: boolean)` beside `setAssistantLevel`, same result shape (`{ ok: true }` or `{ ok: false, code }`), updates the stored profile's `status` on success; spec — src/app/core/services/front-desk-profile-data.service.ts, src/app/core/services/front-desk-profile-data.service.spec.ts
- [x] A4: Put the switch in the status card — shared toggle chip bound to `status !== 'draft'`, hint in `appTooltip`, disabled for staff (`why_not_allowed`), while saving (`why_busy`) and for `suspended` (`fd_status_suspended_why`); success toast `fd_status_saved_on` / `fd_status_saved_off`, failure `save_failed`; drop the line `fd_status_admin`; dictionary keys; spec — src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts, public/assets/data/dictionary.json
- [x] A5: Say so when a page is closed to the business instead of going back to the dashboard in silence — `moduleGuard` shows `module_closed_page` through `UserMsgService` (as an info or error toast, once per redirect) and still returns the dashboard URL tree; spec; dictionary key — src/app/core/guards/module.guard.ts, src/app/core/guards/module.guard.spec.ts, public/assets/data/dictionary.json

## Technical Considerations
- Server side: `createBusinessFor` is called from `server/routes/auth.js` (sign-up, after `INVALID_BUSINESS_KIND` is checked) and from `ensureBusinessForUser` (no kind): only the first passes a kind. `businessSchema.parse` already accepts `modules` (`modulesFieldSchema`); its validation lists only known keys.
- The public page opens for `status` `pilot` or `active` (`PUBLIC_STATUSES` in `server/utils/public-profile.js`), so the owner's "on" is `active`; "off" from `pilot` or `active` is `draft`. The assistant-level lock (`LEVEL_LOCKED` when the page is not `pilot` or `active`) is unchanged: an owner who turns the page off keeps her stored level, which the lock simply refuses to raise again.
- `ModuleService.has` and the server's `requireModule` stay the real gate; the guard message is only the browser's explanation.

## Out of Scope
- Changing the modules of a business that already exists (the platform admin's dialog stays the only way), including a fallback in `modulesOf` from the stored kind.
- The "שמור" button of the platform admin's modules dialog doing nothing until the reason box is filled (the polish part of F-012).
- The AI picture module and its "ask for it" button (decision Q-N2, another plan).
- The assistant level (plan 734: already the owner's one switch) and the front-desk plan (`pilot`, `basic`, `pro`), which stay with the platform admin.
- A migration or backfill of the existing businesses that have a kind but no stored modules.

## Critical Questions
- Q: Who switches the front-desk page on? A: decided by the Human (Q-N1, 2026-12-16): the owner, one switch in settings; the admin gate stays only for the AI picture module.
- Q: Can the owner lift a `suspended` page? A: decided by Planner (recommended): no, the platform admin's pause stays a safety stop; the switch is disabled with the reason and who to ask.
- Q: Does "on" mean `pilot` or `active`? A: decided by Planner (recommended): `active`; a page the admin already set to `pilot` shows as on and turning it off makes it `draft`.
- Q: Do existing businesses get their kind's tools? A: decided by Planner (recommended): no, only new sign-ups; the platform admin keeps adjusting existing ones (a change of every existing kind-set business would also touch the running big check).

## Execution Notes
- Size: 13 scope files (5 code, 4 specs, 1 new server test, 1 schema, 1 breadcrumbs row) plus the dictionary, over the usual 8, because the cause has two findings on two layers (server sign-up and a new owner route, then three client files). No spare plan number was given, so it stays one plan; A1 (sign-up), A2-A4 (the switch) and A5 (the guard message) can each be a commit.
- behaviour: only a business created after this plan gets its kind's modules; existing businesses keep their stored list.
- behaviour: the owner's switch moves the status between `draft` and `active`; a `pilot` page shows as on and turns off to `draft`.
- behaviour: a `suspended` page cannot be switched on by the owner (409 `STATUS_SUSPENDED`; the switch is disabled with a reason).
- behaviour: turning the page off keeps the stored assistant level; the level lock only refuses to raise it again.
- behaviour: the closed-page message is the same text for every page and every role ("ask the FoodVibe team"), because only the platform admin changes modules.
- behaviour: switching the page on or off asks for no confirmation (nothing is deleted).
- Open plans sharing files (different parts, no Depends-on needed): 921 (VAT rate: `server/services/business.js` and `server/routes/business.js`, the settings routes), 752 (`server/services/business.js` and `server/breadcrumbs.md`), 678 (`frontdesk-settings.page.spec.ts`, the simulator card) and every plan that appends to `server/breadcrumbs.md`. 931 and 954 (front desk requests and bookings) write other files; 747, 758, 759 and 762 match only through their `src/app/**` globs.
- Build of run readiness-fixes-4: the earlier build on `origin/park/readiness-fixes-2-932` (c05432fe, bb1fe056, 8fde57ef) was applied on the current run branch without conflicts.
- Evidence: `node scripts/test-server.mjs` → exit 0, Test Files 212 passed, Tests 3339 passed.
- Evidence: `pnpm exec ng test` on the module.guard, front-desk-profile-data.service, frontdesk-settings.page, diagnosis.guard and monthly-plan.guard specs → exit 0, TOTAL: 55 SUCCESS.
- Evidence: `pnpm run build` → output written to dist/food-vibe1.0; kit-manifest-check → ok, 0 unclassified; `scripts/scope-check.mjs --diff=origin/orch/readiness-fixes-4` → SCOPE: ok; log-query → SKIP: no database configured.
- Not run by the builder (the shell hook refuses them as whole suites): override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check. The gate runs them.
- Review fix rev-1: the switch has one tooltip, on the focusable checkbox (`disabledWhyTip`, or the reason while disabled), anchored to the chip, so hover, Tab and tap show it. `pnpm exec ng test` on the same five specs → exit 0, TOTAL: 58 SUCCESS (3 new: focus, hover, tap).
