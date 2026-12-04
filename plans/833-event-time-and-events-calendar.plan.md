# Plan 833 — Event time and events calendar

Status: draft
Depends-on: none
Snapshot: 829c325e

## Problem Statement

An event today has a date and nothing else: no start time, no serving time. The chef cannot say "the guests arrive at 19:00, dinner is served at 20:30", and the only place that shows when events happen is a list (menu library, sorted by date) and a 14-day "upcoming" card on the dashboard. A caterer with several events a month needs to see them laid out on a calendar and be warned when two events fall on the same day.

This plan adds two optional times to an event (start and serve, 24-hour `HH:MM`), set next to the date in the event editor, and a new "יומן אירועים" page with a month view and a week view. Each day shows its events in time order with the stage, and a day that holds two or more live events is marked as a clash. The "needs attention this week" view of the audit (quotes without reply, open balances, orders to send) is a follow-up: it needs payments (E-02) and the quote (E-01) first.

Facts found in the code (`origin/orch/pilot-w2`): `eventDate` is an ISO `yyyy-mm-dd` string (`shared/schemas/entities/menu-event.schema.ts`, `eventDate: z.string().optional()`); the only existing time-like field is `siteLogistics.meetingAt` (a date, not a time, and server-owned). `app-time-field` (plan 537, `src/app/shared/time-field/`) already gives a typed or picked 24-hour time (`value` is `HH:MM` or empty, output `committed`). The editor (`menu-intelligence.page`) already holds the date in `form_` and shows it with `app-date-field`. The events list is read from `MenuEventDataService.allMenuEvents_()` and the server already hides events from staff whose stage the owner did not allow, so the calendar needs no new server route. `/bookings` is restaurant table bookings and is not touched.

## Goals & Success Criteria

**Primary:** the chef sets a start and a serve time on an event, and opens one page that shows the month or the week of events in time order and flags days with two live events.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/event-time-schema.test.js` passes (the schema accepts `19:30` and an empty string, refuses `25:00` and `7:30`, and a saved event reads its times back).
- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/pages/events-calendar/event-calendar.util.spec.ts`.
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/833-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id of a seeded event>`, type `1930` in the field labelled "שעת תחילה" and leave the field → the field shows "19:30".
- [ui] `e2e/ui/833-2.spec.ts`: the spec creates two events on the same future day through the data API (and deletes them after), then opens `/events-calendar?view=week&date=<that day>` → the text "התנגשות" shows on that day.
- [human] Look and fit of the calendar: open "יומן אירועים" from the menus tab chips on a phone width (360px) and on a desktop; month and week views read right to left, the previous and next buttons move in the right direction for Hebrew, nothing scrolls sideways, and tapping an event opens its editor and the back button returns to the same month.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it.
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own.
- [human] On the real demo data: set a start and serve time on one event, save, reload → both times are still there; the event shows its start time in the calendar and in the menu library list is still ordered by date.

## Execution Mode
- Parallel: yes — shares only append-only hotspots and the event editor files with sibling 1b plans, listed under Technical Considerations.
- Concurrent plans: sibling 1b plans 827–832 (their edits to the editor files and the schema file are additive)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
src/app/core/models/menu-event.model.ts
server/test/event-time-schema.test.js
src/app/pages/events-calendar/**
src/app/pages/events-calendar/event-calendar.util.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/app.routes.ts
src/app/pages/breadcrumbs.md
public/assets/data/dictionary.json
e2e/ui/833-1.spec.ts
e2e/ui/833-2.spec.ts
src/app/core/utils/event-copy.util.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the two new fields are added to the shared Zod schema `menu-event.schema.ts`, so the server validates them on every write like every other event field; no route, no collection and no server file changes.
- INV-none: preserves — INV-1 (staff see only the stages the owner allowed) holds because the calendar reads the same `allMenuEvents_()` list the server already filtered; INV-2, INV-3, INV-5, INV-6 and INV-7 are not reached.

## Reuse Check

- `src/app/pages/events-calendar/` page — family: list-page — rung: 1 — why: uses `app-page-header` and the board recipe (`.c-glass-panel` panels, `.c-chip`, `app-empty-state`, `app-loader`); the month and week grid is page-local layout and adds no `.c-*` class and no shared piece.
- `src/app/pages/events-calendar/event-calendar.util.ts` — family: helpers — rung: 4 — why: no existing helper builds a month or week grid of days or finds days holding two events; `date-input.util.ts` only converts one ISO date and `time-input.util.ts` only parses one time. The util is pure functions, kept beside its only user so no shared registry entry is needed.
- Page-local calendar classes in `events-calendar.page.scss`: `.cal`, `.cal-toolbar`, `.cal-title`, `.cal-views`, `.cal-view`, `.cal-month`, `.cal-weekday`, `.cal-cell`, `.cal-cell--other`, `.cal-cell--today`, `.cal-cell--clash`, `.cal-daynum`, `.cal-pills`, `.cal-pill`, `.cal-pill-name`, `.cal-pill-time`, `.cal-pill--done`, `.cal-dot`, `.cal-more`, `.cal-clash`, `.cal-clash-text`, `.cal-week`, `.cal-day`, `.cal-day-head`, `.cal-day-title`, `.cal-event`, `.cal-event-time`, `.cal-event-name`, `.cal-event-serve`, `.cal-event-guests`, `.cal-undated` — family: list-page — rung: 1 — why: page-local layout, no shared piece; colours, sizes and radii use the `--border-*`, `--color-*`, `--fs-*` and `--radius-*` tokens.
- Start and serve time fields in the editor — family: form-field — rung: 1 — why: `app-time-field` (plan 537) used as it is.

## Adopt Check

- none — why: no npm package is added; dates are built with `Date` and `Intl.DateTimeFormat('he-IL')`.
- src/app/pages/events-calendar/event-calendar.util.ts — verdict: skip — why: month and week grids over ISO strings are a few small pure functions; a calendar package would add a dependency and its own styles for no gain.

## Defaults

- app-list-container — exception — why: the calendar is a month and week grid, not a list; it uses `app-page-header` and one glass panel.
- house-sideways-row — exception — why: the grid never scrolls sideways (seven columns fit, a dot per event on a phone); the month and week chips are two buttons and need no rail.
- row-action-icons — exception — why: no row has actions; pressing an event opens it.
- unsaved-changes-on-leave — applies — how: the two time fields are controls of the editor's existing `form_`, so the editor's existing `canDeactivate` guard covers them; the calendar page itself has no form.
- empty-state-on-list — exception — why: the calendar is a grid, not a list; its empty state (no dated events at all) is an `app-empty-state` in place of the grid.
- loading-and-error-states — applies — how: loading shows the app's loader (the resolver loads events first); a failed load shows `app-empty-state` with `alert-triangle`, `load_failed` and a `retry` button calling `MenuEventDataService.retryLoad()`, exactly as the menu library list does.
- hints-in-tooltips — applies — how: the clash mark explains itself in the shared `[appTooltip]`, never a browser `title`.
- house-tooltip — applies — how: every hover hint on the calendar (clash, "+N more", the icon-only previous and next buttons) uses `[appTooltip]`.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive already handles tap dismissal; the calendar adds no hint of its own.
- disabled-explains-why — exception — why: no control on the calendar is ever disabled.
- one-breakpoint-set — applies — how: the page stylesheet uses the project's `$break-*` breakpoints only; on a phone the month grid keeps seven columns with a dot per event instead of a pill, and the week view stacks its days.
- house-keyboard-focus — applies — how: day cells and event pills are real `<button>` or `<a>` elements that take the global focus ring; no custom focus style.
- house-scroll — exception — why: the page scrolls as a whole; no inner scroll area is added.
- loader-centered — applies — how: the loading state uses the shared centred `app-loader` the other pages use.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `eventDate` in `menu-event.schema.ts`, `TimeFieldComponent` (`app-time-field`), `MenuEventDataService.allMenuEvents_` / `loadState_` / `retryLoad`, `isActiveStage` and `stageLabelKey` in `event-stage-ui.util.ts`, `GROUP_BY_PATH_PREFIX` and the `menus` chip group in `tab-chips.component.ts`.

## User Stories
- As a chef, I want to put the start time and the serving time on an event so that my team and I know when to be there and when the food must be on the table.
- As a chef with several events in a month, I want to see them on a month calendar so that I know which days are busy before I accept a new inquiry.
- As a chef, I want a warning when two live events fall on the same day so that I do not promise the same kitchen and staff twice.
- As a staff member, I want to see on the calendar the events I am allowed to see so that I know my week.

## Functional Requirements

### Must Have (P0)
- [ ] An event can hold an optional start time and an optional serve time (`HH:MM`, 24-hour), saved with the event and cleared by emptying the field.
- [ ] The event editor shows both times next to the date.
- [ ] A page `/events-calendar` shows a month view and a week view of dated events, in time order within a day, each opening the event.
- [ ] A day holding two or more live events (any stage except "הסתיים" and "לא נסגר") is marked "התנגשות" with an explanation.
- [ ] The calendar is reachable from the menus tab chips.

### Should Have (P1)
- [ ] A note under the calendar counts events that have no date and links to the menu library.
- [ ] The calendar keeps its view and date in the address (`?view=week&date=2026-12-15`) so back from an event returns to the same month.

### Nice to Have (P2)
- [ ] none — the "needs attention this week" view, a day timeline and vehicle/staff clashes are follow-ups (see Out of Scope).

## UI/UX Notes
- Page recipe: recipe-board — `/events-calendar`: `app-page-header` (title "יומן אירועים"), one `.c-glass-panel` holding the toolbar (previous, "היום", next, the month or week title, and a month / week chip group) and the grid. States: loading — the full-page loader; empty (no dated events at all) — `app-empty-state` in place of the grid with the message `calendar_no_events`; load failed — `app-empty-state` with `alert-triangle`, `load_failed` and `retry`; phone — one column for the page, the month grid stays seven columns with a dot per event, the week view stacks its days.
- Hebrew RTL: weeks start on Sunday, the first column is on the right; use logical CSS properties only. In RTL "previous" is the button on the right (icon `chevron-right`) and "next" the one on the left (icon `chevron-left`); both are icon buttons with `aria-label` and `[appTooltip]`.
- Month names and weekday names come from `Intl.DateTimeFormat('he-IL')`, not from the dictionary.
- An event pill shows the start time (or "ללא שעה" is not shown in the month; the week view shows it), the name and, in the week view, the stage chip (`c-chip c-chip--tag c-chip--sm`, label `stageLabelKey(stage)`); a finished event is faded; an event in "לא נסגר" is not drawn.
- Dictionary keys to add to `public/assets/data/dictionary.json` (same object as `menu_set_date`): `event_start_time` "שעת תחילה", `event_serve_time` "שעת הגשה", `events_calendar` "יומן אירועים", `calendar_view_month` "חודש", `calendar_view_week` "שבוע", `calendar_today` "היום", `calendar_prev` "הקודם", `calendar_next` "הבא", `calendar_clash` "התנגשות", `calendar_clash_hint` "שני אירועים או יותר באותו יום", `calendar_no_time` "ללא שעה", `calendar_more` "עוד", `calendar_no_events` "אין עדיין אירועים עם תאריך", `calendar_undated` "אירועים ללא תאריך", `calendar_serve_at` "הגשה".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: An event can store a start time and a serve time — add `startTime` and `serveTime` to `menuEventSchema`: `z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional()` each, with a one-line comment "Plan 833: 24-hour HH:MM, '' = cleared (an update merges, so a cleared time is sent as '')". They are ordinary fields, not money fields and not in `EVENT_SERVER_FIELDS`. No order rule between the two (a serve time after midnight is legal). Add `startTime?: string` and `serveTime?: string` next to `eventDate` in the `MenuEvent` interface. Write `server/test/event-time-schema.test.js` (pattern of the existing event stage schema test, `menuEventBody` and `stored` from `./helpers/v2-docs`): accepts `19:30`, `00:00`, `23:59` and `''`; refuses `25:00`, `7:30`, `19:60` and `19:30:00`; a POST of an event with both times to `/api/v1/data/menuEvents` as the owner then a GET returns them unchanged; a PUT with `startTime: ''` clears it. — `shared/schemas/entities/menu-event.schema.ts`, `src/app/core/models/menu-event.model.ts`, `server/test/event-time-schema.test.js`
- [x] A2: The editor shows the two times next to the date — in `menu-intelligence.page.ts` add `startTime: ['']` and `serveTime: ['']` to `form_`, import `TimeFieldComponent`, fill them from the loaded event next to `eventDate: event.eventDate || ''` and write `startTime: raw.startTime || ''`, `serveTime: raw.serveTime || ''` next to `eventDate: raw.eventDate || ''` in the saved event (an update merges, so an emptied time is sent as `''`). A new event starts with both empty. Do not add them to `FOCUS_ORDER` and do not send them in the AI menu snapshot. In the template, after the date chip and its `event-chip-sep`, add two `event-meta-chip` chips each holding an `app-time-field` (`inputId` `menu-focus-startTime` / `menu-focus-serveTime`, `ariaLabelKey` `event_start_time` / `event_serve_time`, `[value]` from `form_.controls`, `(committed)` patching the form) with a small visible label from the same keys; the existing `useUnsavedChanges` guard covers them. A half-typed time is left empty by the field and shows its own red mark; nothing else to handle. — `src/app/pages/menu-intelligence/menu-intelligence.page.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.html`
- [x] A3: The calendar's date logic lives in one tested helper — create `src/app/pages/events-calendar/event-calendar.util.ts` with pure functions: `monthGrid(anchorIso, weekStartsOn = 0)` (the weeks covering the month, each a list of 7 ISO dates), `weekDays(anchorIso)` (7 ISO dates, Sunday first), `shiftAnchor(anchorIso, view, delta)` (one month or one week), `eventsByDay(events)` (map ISO date → events: only events with a valid `eventDate`, never stage `not_closed`, sorted by `startTime` with empty times last, then by name), `clashDays(events)` (the ISO dates holding two or more events that satisfy `isActiveStage`) and `undatedCount(events)` (events without a date, not `not_closed`). Dates are handled as ISO strings and built with `Date.UTC` so a daylight-saving change never shifts a day. Write `src/app/pages/events-calendar/event-calendar.util.spec.ts` covering: a month starting on Sunday and one on Saturday, December into January, week Sunday first, shifting from 31 January by one month, sorting with and without times, a finished event does not count for a clash but is listed, a `not_closed` event is dropped, an event without a date counts as undated. — `src/app/pages/events-calendar/event-calendar.util.ts`, `src/app/pages/events-calendar/event-calendar.util.spec.ts`
- [x] A4: A page shows the month or week of events — create `EventsCalendarPage` (standalone, OnPush, signals, `inject()`): reads `MenuEventDataService.allMenuEvents_()` and `loadState_()`; the view (`month` default or `week`) and the anchor date (today by default) come from the address query `view` and `date` (an invalid value falls back to the default) and every change navigates with `queryParamsHandling: 'merge'`, `replaceUrl: true`. Toolbar: previous, "היום", next, the title (month and year for month view; "dd/MM – dd/MM" for week view), and the month / week chips. Month view: seven weekday headers and one cell per day; a cell shows the day number (pressing it opens the week view of that day), up to three events as pills (start time and name; on a phone a dot each) and "עוד N" when there are more (pressing it opens that day's week view); today's cell is marked; days of other months are faded. Week view: seven day blocks, each listing its events in time order with start time (or "ללא שעה"), "הגשה HH:MM" when a serve time exists, the name, the guest count and the stage chip. Pressing an event navigates to `/menu-intelligence/:id`. A clash day shows a chip "התנגשות" with the `AlertTriangle` icon and `[appTooltip]` "שני אירועים או יותר באותו יום", in both views. Below the grid, when `undatedCount` is above 0, a line "אירועים ללא תאריך: N" linking to `/menu-library`. States as in UI/UX Notes (loading, empty, load failed with retry). Staff and owner see the same page; staff get only what the server lets them read. Styles are in the page's own `.scss` with logical properties and `$break-*` breakpoints; no `.c-*` class is added. — `src/app/pages/events-calendar/events-calendar.page.ts`, `src/app/pages/events-calendar/events-calendar.page.html`, `src/app/pages/events-calendar/events-calendar.page.scss`
- [x] A5: The calendar has a route and a tab chip — add the route `events-calendar` to `app.routes.ts` (append after `menu-library`): `canActivate: [authGuard, moduleGuard(['events'])]`, `loadComponent` the new page, `resolve: { menuEventsLoaded: menuEventsEnsureLoadedResolver }`. In `tab-chips.component.ts` add the prefix `['/events-calendar', 'menus']` to `GROUP_BY_PATH_PREFIX` and a chip `{ id: 'events-calendar', labelKey: 'events_calendar', icon: 'calendar-days', path: '/events-calendar', modules: ['events'] }` to the `menus` group after the menu library chip (the `CalendarDays` icon is already registered in `app.config.ts`; run `pnpm run lint:icons` to confirm). A business without the `events` module neither sees the chip nor reaches the route. If the tab chips spec lists the menus chips and fails, update that spec in the same folder. — `src/app/app.routes.ts`, `src/app/core/components/tab-chips/tab-chips.component.ts`
- [x] A6: Hebrew strings and the folder map — add every key listed under UI/UX Notes to `dictionary.json` (append only), add a row `events-calendar/` to `src/app/pages/breadcrumbs.md` ("`/events-calendar` — month and week calendar of events with start time and a same-day clash mark (plan 833); helper `event-calendar.util.ts`"). — `public/assets/data/dictionary.json`, `src/app/pages/breadcrumbs.md`
- [x] A7: Two browser checks — write `e2e/ui/833-1.spec.ts` and `e2e/ui/833-2.spec.ts` as in the Done-when, signing in with the existing `signInQa` helper and calling the data API the way plan 552's browser spec does. 833-1 picks the first event of `/api/v1/data/menuEvents` and does not save (the typed value showing is the assertion). 833-2 creates two events with the same future `eventDate`, each with a minimal valid body (name, eventType, servingType, guestCount, sections `[]`), removes both in `afterAll`, and saves a screenshot. Run both with `pnpm exec playwright test e2e/ui/833-1.spec.ts e2e/ui/833-2.spec.ts` against the slot seeded with `pnpm run seed:qa`. — `e2e/ui/833-1.spec.ts`, `e2e/ui/833-2.spec.ts`

## Technical Considerations
- Dependencies: `app-time-field`, `app-date-field` neighbours in the editor, `MenuEventDataService`, `menuEventsEnsureLoadedResolver`, `isActiveStage` and `stageLabelKey` (`event-stage-ui.util.ts`), `app-page-header`, `app-empty-state`, `app-loader`, the shared tooltip.
- New files needed: `src/app/pages/events-calendar/events-calendar.page.{ts,html,scss}`, `src/app/pages/events-calendar/event-calendar.util.ts`, `src/app/pages/events-calendar/event-calendar.util.spec.ts`, `server/test/event-time-schema.test.js`, `e2e/ui/833-1.spec.ts`, `e2e/ui/833-2.spec.ts`.
- Model changes: `startTime?` and `serveTime?` on `MenuEvent` and the schema.
- Backend / API: none new. The generic data API validates the two fields through the schema. `server/generated/schemas` is rebuilt by `pnpm run build:schemas` (done by `test:server`), never edited by hand.
- Auth and validation: the calendar route needs login and the `events` module; the schema regex is the only validation; who may change an event's fields is unchanged (staff change only events they created).
- Security surface: none — no new input except two short validated strings, no secret, no new endpoint.
- Data / migration: none. Existing events have neither field and show "ללא שעה". No migration.
- Project checks: Hebrew UI strings through `translatePipe` and `dictionary.json`; breadcrumbs row added; the Lucide icons used (`calendar-days`, `chevron-left`, `chevron-right`, `alert-triangle`) are already registered in `app.config.ts`; page recipe stated; log-query and build checks in Done-when. Shared files with sibling 1b plans (827–832, all additive): `menu-event.schema.ts`, `menu-event.model.ts`, `menu-intelligence.page.ts` and `.html`, `app.routes.ts`, `dictionary.json`, `pages/breadcrumbs.md`. Open plans whose scope names `menu-intelligence.page.*`: 770 and 776 (menu text and PDF button), 678 and 821 (other files in the same scope list); this plan only adds form controls and two chips.

## Out of Scope
- The "needs attention this week" view (quotes without a reply, open balances, orders to send) — follow-up after E-01 (client quote) and E-02 (payments).
- A day timeline with set-up, loading and departure times, and clash detection for vehicles and staff — plan K-02 (event timeline), which builds on the times added here.
- Showing the start time in the menu library rows and in the dashboard "upcoming events" card; sorting the library by time — follow-up (the library keeps its date sort).
- Time zones: times are plain local wall-clock times of the venue, never converted.
- Hours-based clash detection (two events on one day with non-overlapping times are still flagged; the chef judges).
- Dragging an event to another day, creating an event by pressing a day, and external calendar export (iCal, Google Calendar).
- Any change to `/bookings` (restaurant table bookings).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-E.md E-06. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- A1–A7 built. Evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); `lint:icons` ok; `breadcrumbs-check` clean; `override-check` ok; `vitest run test/event-time-schema.test.js` → 10 passed.
- `pnpm run test:ci` → 1 FAILED of 4272: `event-copy.util classifies every key of the event schema` (new keys `startTime`, `serveTime` are in neither list of `src/app/core/utils/event-copy.util.ts`). Fix needed there (add both to `OCCURRENCE_FIELDS`: a time belongs to one occasion, like `eventDate`) — file is outside scope: ESCALATE `scope`.
- scope extended: src/app/core/utils/event-copy.util.ts — advisor-approved (833-1); startTime, serveTime added to OCCURRENCE_FIELDS.
- [ui] 833-1, 833-2: written, not run.
