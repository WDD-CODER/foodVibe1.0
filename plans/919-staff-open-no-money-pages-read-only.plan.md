# Plan 919 — Staff can open the restaurant menu, settings and front-desk numbers read-only, and see the event team block without rates

Status: draft
Track: fix
Depends-on: 917
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-38 (findings F-063, F-067)

## Problem Statement

Dandan's rules of 2026-12-16 (Q-006): staff see everything except money, and may not change anything business-wide. Two places
shut staff out of pages that hold no money:

- [F-063](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-063.md): for a staff manager `/restaurant-menu` answers "המסך זמין
  לבעל העסק בלבד", `/settings` answers "ההגדרות זמינות לבעל העסק בלבד" (business name, opening hours, AI usage line), and the
  dashboard has no "השבוע בקבלה" front-desk card; the header has no "תפריט המסעדה" or "הגדרות" link for staff. Q-006 decided:
  open the restaurant menu, settings and front-desk cards read-only, hide owner-only buttons and pay rates.
- [F-067](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-067.md): on an event page a staff user (a kitchen assistant)
  sees nothing of "צוות באירוע": who is booked and how many are still missing per role (e.g. "מתוכנן 6 · משובצים 0 · חסרים 6",
  "שף מתוכנן 1 · משובצים 0 · חסרים 1"). The crew panel hides itself for staff because `crew` is a money-class field
  (`hidden_ = isStaff_()` in `event-crew-panel.component.ts`); the roster itself is "never pay" (plan 852).

What stays closed because it IS money: `/restaurant-menu/sales` (net sales per dish), `/monthly-plan`, `/report`, the settings
tabs of money (business numbers, baseline), the team and access tabs (logins), price history and the invoice import.

## Goals & Success Criteria

Goal: a staff user can open the restaurant menu, settings and the front-desk week card to look (changing nothing, seeing no money), and sees who is booked for an event and how many are missing, without any pay rate.

Finding files: [F-063](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-063.md), [F-067](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-067.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/permissions.test.js`) passes (the staff projection case for `menuDishes` changes): a staff read of `menuDishes` keeps `name`, `course`, `active` and `note` and still drops `priceWithVat`, `typedCost`, `costSource`, `recipeId`, `productId`, `productAmount`, `productUnit`, `components` and `costSnapshot`.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/frontdesk-stats.test.js`) passes with new cases: `GET /api/v1/stats/frontdesk` as staff answers 200 with `requests`, `afterHoursPct`, `outcomes`, `medianMinutesToDecision` and `eventsFromRequests.count`, and without `eventsFromRequests.revenue` and without `baseline`; as owner the answer is unchanged; a staff call with `?businessId=` stays 403.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts` passes with new cases: for a signed-in staff user the page shows the list of dishes with their name and course only (no price, net, cost, profit or profit % cell and no add, edit, remove or import control) and not the owner-only notice; for the owner the page is as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/header/header.component.spec.ts` passes with new cases: the staff menu has "תפריט המסעדה" (for a business with `dish_analysis`) and "הגדרות".
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts` passes with new cases: for staff the tab shows the business name (locked, with the reason "רק בעל העסק יכול לשנות את ההגדרות") and the AI usage card, and none of the profit target, safety margin, overrun, VAT, month targets, delivery commission or labour rates blocks; for the owner the tab is as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.spec.ts` passes with a new case: a staff user sees the sentence "השבוע התקבלו 4 בקשות (0 מחוץ לשעות הפתיחה)" built from the stats answer and nothing with a ₪ sign.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.spec.ts` passes with new cases (numbers of the finding: three role lines, 6 planned, 0 assigned): for staff the panel shows "מתוכנן 6 · משובצים 0 · חסרים 6", the lines "שף מתוכנן 1 · משובצים 0 · חסרים 1", "עוזר מטבח מתוכנן 2 · משובצים 0 · חסרים 2", "מלצר מתוכנן 3 · משובצים 0 · חסרים 3", the people booked with their role name, call time and phone, every box locked with the reason "רק הבעלים יכולים לשנות סכומים", no link to the settings and no ₪ amount; for the owner the panel is as before.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Sign in as a staff manager of a restaurant · header "תפריט המסעדה" · the dishes with their course, no price or cost, no add or edit button.
- [human] Sign in as a staff manager · header "הגדרות" · the page opens on the business tab with the business name (locked) and the AI usage line; there are no tabs for team, access, baseline or usage, and no number of money anywhere.
- [human] Sign in as a staff manager · dashboard · the card "השבוע בקבלה" shows this week's requests and after-hours count, no ₪ amount.
- [human] Sign in as a staff kitchen assistant · an event with a crew (6 planned, none booked) · the block "צוות באירוע" shows the planned, booked and missing numbers per role and the people booked; "הוספת איש צוות" is greyed with a hover reason; there is no pay rate and no ₪.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the locked name box of the settings, the greyed crew buttons).
- [human] the list's page with no items · open the page · a message says the list is empty (the restaurant menu of a staff user in a business with no dish).
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line (the restaurant menu as a staff user).

Proved later by (Phase 3, run by the loop, not the builder): kept script roles.mjs, kept script roles-screens.mjs, kept script roles-screens-report.mjs (the findings name no truth row ids).

## Execution Mode
- Parallel: no — the event team block reads `crew` and `labour[]` as plan 917 leaves them for staff, and the settings page reads the staff `GET /business` answer 917 defines.
- Concurrent plans: none.
- Isolated DB: no
- Hold: none — code-only; no stored data changes.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/staff-fields.ts
server/routes/stats.js
server/test/permissions.test.js
server/test/frontdesk-stats.test.js
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/core/components/header/header.component.ts
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.spec.ts
src/app/pages/settings/settings-tabs.ts
src/app/pages/settings/settings.page.ts
src/app/pages/settings/settings.page.html
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.ts
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.html
src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts
src/app/pages/settings/components/business-name-form/business-name-form.component.ts
src/app/pages/settings/components/business-name-form/business-name-form.component.html
src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.ts
src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.spec.ts
src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts
src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.html
src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/appRoot/app.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — staff read more of their own business (names, counts), never money, and still write nothing business-wide: every owner-only write (`editSettings`, `manageTeam`) keeps its server check; the front-desk stats route stays behind `verifyToken` and the module gate, and drops the money fields for staff.
- INV-2: preserves — no tenancy or master rule is touched.
- INV-3: preserves — no cross-document write is added; the read-only pages write nothing.
- INV-4: preserves — `staff-fields.ts` is a read allow-list in the shared schema package; no entity shape changes and the server still validates every write.

## Reuse Check

- none — the staff views reuse the existing list shell of the restaurant menu, the settings tab components, the front-desk week card and the crew panel with their existing `[appDisabledWhy]` locks and the PermissionService (`isStaff_()`); no new component, util, pipe, service or `.c-*` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the staff pages are read-only, nothing can be left unsaved
- confirm-destructive-action — exception — why: staff get no delete or remove control on these pages
- empty-state-on-list — applies — how: the staff restaurant menu list keeps the page's existing empty state when there is no dish
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — applies — how: the staff dish list is the page's existing `app-list-shell`, only with fewer columns
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — applies — how: the locked business name box and the greyed crew controls use `[appDisabledWhy]` with `fd_settings_owner_only` and `money_locked_hint`; never a bare `disabled`
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — applies — how: the staff dish list declares its two columns (name, type) through the page's existing `columns` (`ListColumn`) and `appColumnCarouselGroup`
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: staff get no row actions in the dish list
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
- As a restaurant manager (staff), I want to open the restaurant menu and the settings to look, so that I know what is on the menu and what AI allowance is left without asking the owner.
- As a kitchen assistant (staff), I want to see who works an event and how many people are still missing, so that I know whether the shift is covered.
- As an owner, I want none of my prices or pay rates on those pages, so that opening them to staff costs me nothing.

## Functional Requirements

### Must Have (P0)
- [ ] A staff read of `menuDishes` returns `name`, `course`, `active` and `note` (plus the base fields) and no other field.
- [ ] `GET /api/v1/stats/frontdesk` answers staff with the counts and no money: `eventsFromRequests.revenue` and `baseline` are left out. Owner, consultant and platform-admin answers are unchanged.
- [ ] `/restaurant-menu` for a signed-in staff user lists dishes by course with name and course only, read-only, with no money cell and no add, edit, remove, import or sales control; `/restaurant-menu/sales` stays closed with its notice.
- [ ] The header offers staff "תפריט המסעדה" (module `dish_analysis`) and "הגדרות", in the pills, the phone bar and the profile menu.
- [ ] `/settings` for staff has one tab, "business": the business name locked with "רק בעל העסק יכול לשנות את ההגדרות" and the AI usage card; the number blocks, labour rates, baseline, team, access and usage tabs are owner-only as today.
- [ ] The dashboard card "השבוע בקבלה" shows for staff when the front desk is in use; the set-up checklist card stays owner-only.
- [ ] The event team block shows for staff: totals and per-role lines (planned, booked, missing, extra), the booked people with role, phone and call time, all controls locked with `money_locked_hint`; no role-rate list, no link to the settings, no ₪.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page or frame; each staff view is the existing page with fewer parts. The staff dish list reuses the restaurant menu's own `app-list-shell` and empty state.
- Dictionary keys: none new. Reasons reuse `fd_settings_owner_only` ("רק בעל העסק יכול לשנות את ההגדרות") and `money_locked_hint` ("רק הבעלים יכולים לשנות סכומים"); the notice `restaurant_menu_owner_only` stays for `/restaurant-menu/sales`.
- The crew panel for staff reads the role names from the event's own `labour[]` lines (the staff answer keeps `roleKey`, `roleName`, `count`, `hours`, drops only `rate`), never from the business settings, which staff no longer receive (plan 917).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let staff read the dish names of the restaurant menu and the front-desk counts — `STAFF_READ_FIELDS.menuDishes` becomes `name`, `course`, `active`, `note`; `GET /stats/frontdesk` lets staff in and removes `eventsFromRequests.revenue` and `baseline` from their answer; update and extend the two server tests — shared/schemas/staff-fields.ts, server/routes/stats.js, server/test/permissions.test.js, server/test/frontdesk-stats.test.js
- [x] A2: Show staff the restaurant menu as a plain read-only list — a staff variant with the name and type columns, loading the dishes (names only) for staff, no cost watching, no write control; keep the owner-only notice for the sales page — src/app/pages/restaurant-menu/restaurant-menu.page.ts, src/app/pages/restaurant-menu/restaurant-menu.page.html, src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
- [x] A3: Put the menu and settings links in the staff header — show "תפריט המסעדה" to any signed-in member of a business with `dish_analysis` and "הגדרות" to any signed-in member — src/app/core/components/header/header.component.ts, src/app/core/components/header/header.component.html, src/app/core/components/header/header.component.spec.ts
- [x] A4: Open the settings page to staff on the business tab only — the tab list marks `business` as readable by staff, the page shows only that tab for staff, the tab shows the locked name and the AI usage card and skips the number forms and the labour rates, the name form locks its box and save for staff with the reason — src/app/pages/settings/settings-tabs.ts, src/app/pages/settings/settings.page.ts, src/app/pages/settings/settings.page.html, src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.ts, src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.html, src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts, src/app/pages/settings/components/business-name-form/business-name-form.component.ts, src/app/pages/settings/components/business-name-form/business-name-form.component.html
- [x] A5: Show the "השבוע בקבלה" card to staff — it loads and shows for any member, not only the owner, and is covered by a staff case — src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.ts, src/app/pages/dashboard/components/frontdesk-week-card/frontdesk-week-card.component.spec.ts
- [x] A6: Show staff the event team block without rates — the crew panel no longer hides itself for staff, takes its roles from the event's labour lines, hides the "no roles, set them in settings" line and every rate, keeps all controls locked; the event page form accepts a labour line that has no rate for staff (the field is not asked of them) — src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.ts, src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.html, src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.spec.ts, src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html

## Technical Considerations
- Server: `staffProjection` already trims to `STAFF_READ_FIELDS`; plan 724 set `menuDishes: []` (base fields only). Q-006 (2026-12-16) supersedes that for the four non-money fields; the money fields (`priceWithVat`, `typedCost`, the cost sources, `costSnapshot`) stay trimmed. `/restaurant-menu` writes (`watchCosts_` stores baselines) are skipped for staff as today.
- `GET /stats/frontdesk` was owner-only because the answer carries `eventsFromRequests.revenue` and the owner's `baseline`; removing both for staff is what makes the counts safe to show.
- The staff event page builds its money form from an event whose `labour[]` rows have no `rate` (plan 917). Plan 917 restores the stored rate when staff save their own event; here the page form must not turn the missing rate into an invalid form.
- Backend / API impact: one route opened to staff with a trimmed answer; no new route. Auth: `verifyToken` and the module gate stay; the money check becomes "trim for staff". Validation: none. Security surface: staff read more non-money data of their own business. Data / migration impact: none.

## Out of Scope
- `/restaurant-menu/sales`, `/monthly-plan` and `/report`: money pages, stay owner-only (the silent redirect of `/monthly-plan` for staff is not changed here).
- The settings tabs team, access, baseline and usage; the dashboard set-up checklist and the opening-details banner (money baseline).
- Editing anything on these pages by staff.
- What staff READ of money — plan 917; what staff may WRITE business-wide — plan 918.

## Critical Questions
- Q: Which settings tabs open for staff? A: decided by Planner (recommended): only "business", showing the business name (locked) and the AI usage line, because the other tabs are money (numbers, baseline) or logins (team, access) or an owner usage report; F-063 itself asks Dandan whether the team list is meant for the owner and Q-006 answers only "open read-only, hide pay rates".
- Q: Is `/restaurant-menu` a money page? A: decided by Planner (recommended): its dish list is not (name, course, order), its prices and costs are; staff get the list without them. The sales page stays closed.
- Q: The kitchen-assistant "הוספת איש צוות" button? A: decided by Planner (recommended): shown, greyed, with the reason `money_locked_hint`, because `crew` is still a money-class field for writes (`editMoney`, plan 852).

## Execution Notes
- behaviour: staff open `/restaurant-menu` and `/settings` (business tab only) read-only; the sales page, monthly plan and report stay closed.
- behaviour: staff see the "השבוע בקבלה" counts and no front-desk money.
- behaviour: the crew panel shows for staff with every control locked and the reason on hover.
- Size: 25 files in scope (4 server, 21 client); A1 is shippable alone, A2 to A6 are one screen each.
- Overlap: plan 917 (Depends-on) filters the same `crew` and `labour` answers and the staff settings; plan 918 locks the metadata, supplier and venue pages (no shared file); plans 925 and 906 (design) edit event page files (`menu-intelligence.page.*`, the pricing meter), not the crew panel.
- Evidence: `node scripts/test-server.mjs` (focused, incl. permissions + frontdesk-stats) → exit 0, 17 files / 315 tests pass.
- Evidence: ng test --include restaurant-menu.page (40), header (35), business-settings-tab, business-name-form (4), settings.page (13), frontdesk-week-card (5), event-crew-panel (9), menu-intelligence.page (24), app.component (8) → all exit 0, 0 failed.
- Evidence: `pnpm run build` → exit 0; lint:icons, lint:no-native-select, breadcrumbs, ci-scope, override, plan-ledger, log-query, kit-manifest, kit-checks → exit 0. Gate suites (lint, test:ci, test:server whole) not run: left to the gate.
- behaviour: the staff event page keeps labour lines that have no `rate` (the form does not ask staff for one); reverse: drop the staff branch in `buildEventFromForm`.
- behaviour: the staff restaurant menu list shows active dishes only, without search or filters; reverse: add them to the staff shell.
- scope extended: src/app/pages/settings/settings.page.spec.ts — beside scoped settings.page.ts; two staff cases updated to the new behaviour.
