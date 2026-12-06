# Plan 851 — Event timeline and day schedule

Status: draft
Depends-on: 833
Snapshot: 8ba74b49

## Problem Statement

An event today has a date, and (after plan 833) a start time and a serve time. It has no schedule for the day itself: when the cooks start prepping, when the van is loaded, when it leaves, when the team arrives and sets up, when the food is served, when the team packs up and when everything is back. Caterers keep this in a notebook or a chat message. It cannot be printed for the crew, it is not on the phone of the person who needs it at 06:00, and nobody sees that two events on one day need the same crew in overlapping hours.

This plan adds an optional **timeline** to an event: a short list of steps, each a kind (prep, loading, departure, arrival, setup, serving, teardown, return, or a free custom step), a 24-hour time and a short note. One button fills it from the event's serve time, counting backward (and forward for teardown and return) from built-in offsets; the chef then edits any step. A new page "לוח יום" (`/day-schedule?date=YYYY-MM-DD`) lists one day's steps of all live events as one time-ordered list, flags events whose hours overlap, prints on one page and reads well on a phone. `?event=<id>` narrows it to one event, so the same page is that event's printable schedule.

Facts found in the code (`origin/orch/pilot-1b`, plus plan 833 which this plan builds on): `eventDate` is an ISO `yyyy-mm-dd` string and the only time-like field today is `siteLogistics.meetingAt` (a date; server-owned) in `shared/schemas/entities/menu-event.schema.ts`. Plan 833 adds `startTime` and `serveTime` (`HH:MM`, `''` = cleared) to the same schema and the `MenuEvent` model, the `app-time-field` neighbours in the editor, and `/events-calendar`; this plan reads those two fields and never writes them. The event editor `menu-intelligence.page.ts` holds everything in one `form_` (a `FormBuilder` group guarded by `useUnsavedChanges`) and saves the whole event; ordinary event fields travel through the generic data API, so the timeline needs no new server route. Under the editor, `app-event-logistics-panel` is the model for a panel that lives under the notes log. Logistics phases (`intake`, `site_visit`) are checklists, not times, and stay as they are. There is no vehicle or staff-per-event entity (audit K-03 is plan 852), so a vehicle or staff clash cannot be computed yet: the day page flags overlapping hours of events only.

## Goals & Success Criteria

**Primary:** the chef fills an event's day schedule in a few taps from its serve time, edits it, and opens one printable, phone-sized page that shows the day's steps for all live events and says which events overlap.

- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/utils/event-timeline.util.spec.ts` (the template counts back from a serve time, leaves out a step that would fall outside the day, sorts by time, finds overlapping events, and the step schema accepts `07:30` and refuses `7:30`, `24:00`, a missing time and a 21st step).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/851-1.spec.ts`: signed in as the QA account, the spec creates an event with `serveTime` `20:00` through the data API (and deletes it after), opens `/menu-intelligence/<its id>`, opens the card "לוח זמנים לאירוע", presses "מלא לפי שעת ההגשה" → the row "הגשה" shows "20:00" and the row "יציאה" shows "18:00".
- [ui] `e2e/ui/851-2.spec.ts`: the spec creates two events on the same future day through the data API, each with `startTime` and `serveTime` that overlap (`16:00`–`21:00` and `19:00`–`23:00`) and no timeline, then opens `/day-schedule?date=<that day>` → the text "חפיפה" shows twice and the first event's name shows with "הגשה" and "21:00".
- [human] Look and fit of the day page: open "לוח יום" from the menus tab chips on a phone width (360px) and on a desktop; the times read right to left in a clear column, the previous-day and next-day buttons move the right way for Hebrew, nothing scrolls sideways, and the print preview shows one clean page with no buttons.
- [human] Real demo data: on a seeded event with a serve time, press "מלא לפי שעת ההגשה", change the loading time, save the event, reload → the edited timeline is still there; open its "לוח יום" link → the steps appear in time order under the event name.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (the blocked "מלא לפי שעת ההגשה" on an event with no serve time).
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (on an event that already has steps, press "מלא לפי שעת ההגשה" and cancel: the steps stay).
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (the step rows in the card show only the trash icon).
- [human] the list's page with no items · open the page · a message says the list is empty (`/day-schedule` on a day with no events: "אין אירועים ביום הזה").
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the blocked "מלא לפי שעת ההגשה" on an event with no serve time).
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it.
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own.

## Execution Mode
- Parallel: yes — shares only append-only hotspots and the event editor files with sibling plans, listed under Technical Considerations.
- Concurrent plans: siblings 843–854 (their edits to the editor files and the schema file are additive); builds on 833 in the same run branch.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
src/app/core/models/menu-event.model.ts
src/app/core/utils/event-timeline.util.ts
src/app/core/utils/event-timeline.util.spec.ts
src/app/pages/menu-intelligence/components/event-timeline-panel/**
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/day-schedule/**
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/core/components/tab-chips/tab-chips.component.spec.ts
src/app/app.routes.ts
src/app/pages/breadcrumbs.md
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/851-1.spec.ts
e2e/ui/851-2.spec.ts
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

- INV-4: preserves — the new `timeline` field is added to the shared Zod schema `menu-event.schema.ts`, so the server validates it on every write like every other event field; no route, no collection and no server file changes.
- INV-none: preserves — INV-1 (staff see only the stages the owner allowed) holds because the day page reads the same `allMenuEvents_()` list the server already filtered; the timeline holds no money. INV-2, INV-3, INV-5, INV-6 and INV-7 are not reached.

## Reuse Check

- `src/app/pages/menu-intelligence/components/event-timeline-panel/` component — family: form-field — rung: 1 — why: a card under the notes log built like `app-event-logistics-panel` (collapsed card, `c-glass-panel`, shared `app-time-field`, `app-custom-select`, the shared tooltip); it adds no `.c-*` class.
- `src/app/pages/day-schedule/` page — family: list-page — rung: 1 — why: `app-page-header` plus one `.c-glass-panel` (the board recipe), `app-empty-state`, `app-loader`; the day list and the print layout are page-local and add no shared piece.
- `src/app/core/utils/event-timeline.util.ts` — family: helpers — rung: 4 — why: no helper turns a serve time into a list of steps or finds overlapping events; `time-input.util.ts` only parses one time and the 833 calendar util only builds date grids. Pure functions, used by the panel and the day page, so it lives in `core/utils`.
- Panel-local classes `.timeline-kind`, `.timeline-label`, `.timeline-step-note`, `.timeline-error`, `.timeline-hint` — family: form-field — rung: 1 — why: sizing and spacing hooks on the shared select, time and text fields in the timeline rows; they add no look of their own. The button row uses the engine `.c-chip-group`.
- Page-local classes `.day`, `.day-toolbar`, `.day-title`, `.day-print-title`, `.day-list`, `.day-row`, `.day-row--done`, `.day-time`, `.day-main`, `.day-label`, `.day-event`, `.day-note` — family: list-page — rung: 1 — why: layout hooks of the day schedule rows inside the one glass panel; no shared piece lists time-ordered rows.
- Panel-local classes `.timeline`, `.timeline-head`, `.timeline-toggle`, `.timeline-title`, `.timeline-chevron`, `.timeline-chevron--open`, `.timeline-link`, `.timeline-body`, `.timeline-row` — family: form-field — rung: 1 — why: layout hooks of the collapsed card, built like the logistics panel.
- Time fields in the panel — family: form-field — rung: 1 — why: `app-time-field` (plan 537) used as it is.

## Adopt Check

- none — why: no npm package is added; times are minutes arithmetic on `HH:MM` strings and `window.print()` prints the page like the loading list does.
- src/app/core/utils/event-timeline.util.ts — verdict: skip — why: minutes arithmetic on `HH:MM` strings and a fixed offset table are a few small pure functions; a scheduling package would add a dependency for no gain.

## Defaults

- confirm-destructive-action — applies — how: `src/app/core/services/confirm-modal.service.ts` (the shared confirm modal) asks before "מלא לפי שעת ההגשה" replaces existing steps; deleting one step is undone by leaving the editor without saving, so it needs no extra confirm.
- app-list-container — exception — why: the day page is a time-ordered schedule, not a list of records; it uses `app-page-header` and one glass panel.
- house-sideways-row — exception — why: nothing on the page scrolls sideways; each step is one row of time, label, event and note that wraps on a phone.
- row-action-icons — applies — how: in the panel each step row has one icon button "מחק שלב" (`trash-2`) with an `aria-label` and `[appTooltip]`; the day page has no row actions.
- unsaved-changes-on-leave — applies — how: the timeline is a control of the editor's existing `form_`, so the editor's existing `useUnsavedChanges` guard covers it; the day page has no form.
- empty-state-on-list — applies — how: a day with no live events shows `app-empty-state` with `calendar_no_events_day` instead of the list.
- loading-and-error-states — applies — how: loading shows the app's loader (the route resolver loads events first); a failed load shows `app-empty-state` with `alert-triangle`, `load_failed` and a `retry` button calling `MenuEventDataService.retryLoad()`, exactly as the menu library list does.
- hints-in-tooltips — applies — how: the overlap mark and the icon buttons explain themselves in the shared `[appTooltip]`, never a browser `title`.
- house-tooltip — applies — how: every hover hint on the panel and the page uses `[appTooltip]` / `[appDisabledWhy]`.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive already handles tap dismissal; this plan adds no hint of its own.
- disabled-explains-why — applies — how: the "fill from serve time" button is disabled with `[appDisabledWhy]` "קבעו שעת הגשה לאירוע" when the event has no serve time, and when the event is finished it says `why_menu_event_finished`.
- one-breakpoint-set — applies — how: the page and panel stylesheets use the project's `$break-*` breakpoints only.
- house-keyboard-focus — applies — how: every control is a real `<button>`, `<a>` or the shared fields and takes the global focus ring; no custom focus style.
- house-scroll — exception — why: the page scrolls as a whole; no inner scroll area is added.
- loader-centered — applies — how: the loading state uses the shared centred `app-loader` the other pages use.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `startTime` and `serveTime` in `menu-event.schema.ts` and `MenuEvent` (plan 833), `TimeFieldComponent` (`app-time-field`), `form_` and `useUnsavedChanges` in `menu-intelligence.page.ts`, `app-event-logistics-panel` in `menu-intelligence.page.html`, `MenuEventDataService.allMenuEvents_` / `loadState_` / `retryLoad`, `isActiveStage` in `event-stage-ui.util.ts`, `menuEventsEnsureLoadedResolver`, `GROUP_BY_PATH_PREFIX` and the `menus` chip group in `tab-chips.component.ts` (plan 833's `events-calendar` chip).

## User Stories
- As a chef, I want to fill the day's schedule from the serving time in one tap so that I do not work out "loading at 15:30, leave at 16:00" in my head for every event.
- As a chef, I want to change any step and add my own (for example "pick up ice") so that the schedule fits this event, not a template.
- As a cook or driver, I want one page on my phone with the day's times in order so that I know when to be where without calling the chef.
- As a chef, I want to print the day's schedule on one page so that the crew has it on the wall of the kitchen.
- As a chef with two events on one day, I want a warning when their hours overlap so that I do not promise the same crew and kitchen twice.

## Functional Requirements

### Must Have (P0)
- [ ] An event can hold an optional timeline of up to 20 steps: kind, time (`HH:MM`), optional note (up to 120 characters), and a name for a custom step (up to 60 characters). It is saved with the event through the editor's Save.
- [ ] The editor has a card "לוח זמנים לאירוע" under the logistics panel: add a step, change a step's kind, time or note, delete a step, and "מלא לפי שעת ההגשה" to fill the steps from the serve time. Steps always show sorted by time.
- [ ] `/day-schedule?date=…` lists one day's steps of all live events in one time-ordered list, names the event on each row, marks events whose hours overlap with "חפיפה", and prints on one page. `?event=<id>` shows one event only.
- [ ] The page is reachable from a tab chip and from a link in the editor's card.

### Should Have (P1)
- [ ] An event with a start or serve time but no timeline still appears on the day page with those two times as rows ("תחילה", "הגשה"), so the page is useful before anyone fills a timeline.
- [ ] Previous-day, "היום" and next-day buttons keep the date in the address, so back from an event returns to the same day.

### Nice to Have (P2)
- [ ] none — templates per event type, vehicle and staff clashes, and sending the schedule to the crew are follow-ups (see Out of Scope).

## UI/UX Notes
- Page recipe: recipe-board — `/day-schedule`: `app-page-header` (title "לוח יום"), one `.c-glass-panel` holding the toolbar (previous day, "היום", next day, the date as a long Hebrew date, a "הדפס" button, and when filtered to one event a chip with its name and an "כל האירועים" button that removes `event`) and the list. States: loading — the full-page loader; empty (no live event that day) — `app-empty-state` with `calendar_no_events_day`; load failed — `app-empty-state` with `alert-triangle`, `load_failed` and `retry`; phone — one column, the time on its own line above the label.
- Page recipe: none — print sheet — the printed day page is the same page with `@media print`: the toolbar, the header buttons and the tab chips are hidden, the list keeps its order and rows do not split across pages.
- Day list: one row per step — time (large), step label, event name (a link to `/menu-intelligence/:id`), the note. Rows of one event that overlaps another carry a chip "חפיפה" with `alert-triangle` and `[appTooltip]` "האירוע חופף לאירוע אחר באותו יום: <names>". Events in "הסתיים" are shown faded and never marked as overlapping; events in "לא נסגר" are not shown. An event with no times at all appears once at the end with "אין שעות" and its link.
- Panel: collapsed by default like the logistics card; header "לוח זמנים לאירוע" with the step count and a link "לוח יום" (to `/day-schedule?date=<event date>&event=<id>`, shown only when the event has a date). Rows: `app-custom-select` for the kind (the eight kinds and "שלב אחר"; a custom step also shows a text box for its name), `app-time-field`, a note text box, a delete icon. Buttons: "הוסף שלב" and "מלא לפי שעת ההגשה". When steps already exist, filling asks first through the shared confirm dialog ("להחליף את השלבים הקיימים?") and replaces them only on yes.
- Hebrew RTL: logical CSS properties only. In RTL "previous day" is the button on the right (`chevron-right`) and "next day" on the left (`chevron-left`); both are icon buttons with `aria-label` and `[appTooltip]`.
- The template (built-in, minutes from the serve time): prep −360, loading −150, departure −120, arrival −90, setup −75, serving 0, teardown +120, return +180. A step that would fall before 00:00 or after 23:59 is left out of the fill.
- Dictionary keys to add to `public/assets/data/dictionary.json` (append only): `event_timeline` "לוח זמנים לאירוע", `timeline_fill` "מלא לפי שעת ההגשה", `timeline_add_step` "הוסף שלב", `timeline_delete_step` "מחק שלב", `timeline_replace_confirm` "להחליף את השלבים הקיימים?", `timeline_need_serve_time` "קבעו שעת הגשה לאירוע", `timeline_step_name` "שם השלב", `timeline_note` "הערה", `timeline_max_steps` "אפשר עד 20 שלבים", `timeline_open_day` "לוח יום", `timeline_step_prep` "התחלת הכנות", `timeline_step_loading` "העמסה", `timeline_step_departure` "יציאה", `timeline_step_arrival` "הגעה", `timeline_step_setup` "הקמה", `timeline_step_serving` "הגשה", `timeline_step_teardown` "פירוק", `timeline_step_return` "חזרה", `timeline_step_custom` "שלב אחר", `timeline_start_row` "תחילה", `day_schedule` "לוח יום", `day_schedule_overlap` "חפיפה", `day_schedule_overlap_hint` "האירוע חופף לאירוע אחר באותו יום:", `day_schedule_all_events` "כל האירועים", `day_schedule_print` "הדפס", `day_schedule_no_times` "אין שעות", `calendar_no_events_day` "אין אירועים ביום הזה".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: An event can store a day timeline — add and export `eventTimelineSchema` in `menu-event.schema.ts`: an array of at most 20 `z.strictObject({ _id: z.string().min(1).max(40), key: z.enum(['prep','loading','departure','arrival','setup','serving','teardown','return','custom']), label: z.string().trim().min(1).max(60).optional(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), note: z.string().max(120).optional() })`, and `timeline: eventTimelineSchema.optional()` on `menuEventSchema` next to `eventDate`, with a one-line comment "Plan 851: ordinary event field, saved with the editor; a custom step needs `label`". Add `timeline?: EventTimelineStep[]` and `EventTimelineStep` / `EventTimelineKey` types to `menu-event.model.ts`. It is an ordinary field: not a money field, not in `EVENT_SERVER_FIELDS`; an update replaces the whole array (an emptied timeline is sent as `[]`). — `shared/schemas/entities/menu-event.schema.ts`, `src/app/core/models/menu-event.model.ts`
- [x] A2: The timeline logic lives in one tested helper — create `src/app/core/utils/event-timeline.util.ts` with pure functions: `TIMELINE_TEMPLATE` (the eight kinds with their minute offsets from UI/UX Notes), `timelineFromServeTime(serveTime, newId)` (steps for each offset whose result is between 00:00 and 23:59, a step per kind, ids from the `newId` argument so tests are stable; returns `[]` for an empty or invalid serve time), `sortTimeline(steps)` (by time, stable for equal times), `eventSpan(event)` (first and last minute of the event's steps; with no steps, `startTime` to `serveTime` when both exist; `null` otherwise), `overlappingEventIds(events)` (ids of live events — `isActiveStage` — of one day whose spans overlap another's; touching ends such as 16:00–19:00 and 19:00–22:00 do not overlap; a span of a single minute counts), and `daySchedule(events, eventId?)` (the rows of one day: every step as `{ time, kind, label, note, event }`, events with no timeline but a start or serve time contribute rows of kind `start` and `serving`, events with nothing contribute one `noTimes` row last; a `not_closed` event is dropped; rows sorted by time, then by event name; `eventId` narrows to one event). Minutes are plain integers, no `Date`. Write `src/app/core/utils/event-timeline.util.spec.ts` covering: serve 20:00 gives loading 17:30, departure 18:00 and prep 14:00; serve 01:00 drops prep, loading, departure, arrival and setup; serve 23:00 drops return; invalid serve time gives `[]`; sorting with equal times; overlap true for 16:00–21:00 and 19:00–23:00, false for touching ends, false when one event is finished, false for a lone event; `daySchedule` fallback rows, the `noTimes` row, the `eventId` narrowing, the `not_closed` drop; and `eventTimelineSchema` accepts `07:30` and a 20-step array and refuses `7:30`, `24:00`, a step without a time and a 21st step. — `src/app/core/utils/event-timeline.util.ts`, `src/app/core/utils/event-timeline.util.spec.ts`
- [x] A3: The editor has a card for the day schedule — create `EventTimelinePanelComponent` (`app-event-timeline-panel`, standalone, OnPush, signals, `inject()`, section order per the project skill) in `src/app/pages/menu-intelligence/components/event-timeline-panel/`: inputs `steps` (the current list), `serveTime` (string), `eventDate` (string), `eventId` (string or null), `readOnly` (boolean, true for a finished event); output `stepsChange` (the whole new, sorted list). Collapsed by default. Rows and buttons as in UI/UX Notes. "הוסף שלב" adds a `custom` step at 12:00 (refused with the hint `timeline_max_steps` at 20 steps). "מלא לפי שעת ההגשה" is disabled with `[appDisabledWhy]` when `serveTime` is empty or `readOnly`; with existing steps it first asks through `ConfirmModalService`; a cancel changes nothing. A custom step with no name is flagged red under `timeline_step_name` until it is named and is still emitted, so the editor's Save (which the schema refuses for an unnamed custom step) shows its usual save error. A half-typed time is left empty by `app-time-field` and flagged by its own red mark; an empty time is not emitted (the row is held in the panel until it has a time). New ids from `crypto.randomUUID()` sliced to 12 characters. Nothing is saved by the panel itself. — `src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.ts`, `src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.html`, `src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.scss`
- [x] A4: The editor saves the timeline with the event — in `menu-intelligence.page.ts` add a `timeline` control to `form_` (`FormControl<EventTimelineStep[]>` with default `[]`), fill it from the loaded event next to `eventDate: event.eventDate || ''`, and write `timeline: raw.timeline ?? []` into the saved event next to `eventDate: raw.eventDate || ''` (an update replaces, so a cleared timeline is sent as `[]`). A handler `onTimelineChange(steps)` sets the control and marks it dirty so the existing `useUnsavedChanges` guard asks before leaving. Do not add it to `FOCUS_ORDER` and do not send it in the AI menu snapshot. In the template add, after `app-event-logistics-panel` and inside the same `@if (editingId_())`, `<app-event-timeline-panel [steps]="form_.controls.timeline.value" [serveTime]="…serveTime control value" [eventDate]="…" [eventId]="editingId_()" [readOnly]="finished" (stepsChange)="onTimelineChange($event)">`; `finished` is the editor's existing finished-event flag (find it in the page; the same one that disables other controls). If `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts` lists the saved event's exact keys and fails, update that spec in the same folder. — `src/app/pages/menu-intelligence/menu-intelligence.page.ts`, `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts`
- [x] A5: A page shows one day's schedule — create `DaySchedulePage` (standalone, OnPush, signals, `inject()`) in `src/app/pages/day-schedule/`: reads `MenuEventDataService.allMenuEvents_()` and `loadState_()`; the date (today by default) and the optional `event` come from the query `date` and `event` (an invalid date falls back to today; an unknown event id shows the empty state) and every change navigates with `queryParamsHandling: 'merge'`, `replaceUrl: true`. Today's date is built from local time, not UTC. Build the list with `daySchedule` (events whose `eventDate` equals the date) and mark rows with `overlappingEventIds`. Toolbar, list, overlap chip, filtered-event chip, states, print button (`window.print()`) and the print CSS as in UI/UX Notes. Staff and owner see the same page; staff get only what the server lets them read. Each event name links to `/menu-intelligence/:id`. Styles are in the page's own `.scss` with logical properties and `$break-*` breakpoints, `@media print` hides the toolbar and the tab chips (`.no-print`) and uses `break-inside: avoid` on rows; no `.c-*` class is added. — `src/app/pages/day-schedule/day-schedule.page.ts`, `src/app/pages/day-schedule/day-schedule.page.html`, `src/app/pages/day-schedule/day-schedule.page.scss`
- [x] A6: The day page has a route and a tab chip — add the route `day-schedule` to `app.routes.ts` (append after plan 833's `events-calendar` route): `canActivate: [authGuard, moduleGuard(['events'])]`, `loadComponent` the new page, `resolve: { menuEventsLoaded: menuEventsEnsureLoadedResolver }`. In `tab-chips.component.ts` add the prefix `['/day-schedule', 'menus']` to `GROUP_BY_PATH_PREFIX` and a chip `{ id: 'day-schedule', labelKey: 'day_schedule', icon: 'clock', path: '/day-schedule', modules: ['events'] }` to the `menus` group after the `events-calendar` chip (the `Clock` icon is already registered in `app.config.ts`; run `pnpm run lint:icons` to confirm). A business without the `events` module neither sees the chip nor reaches the route. If the tab chips spec lists the menus chips and fails, update it in the same folder. — `src/app/app.routes.ts`, `src/app/core/components/tab-chips/tab-chips.component.ts`, `src/app/core/components/tab-chips/tab-chips.component.spec.ts`
- [x] A7: Hebrew strings, folder map and registries — add every key listed under UI/UX Notes to `dictionary.json` (append only); add a row `day-schedule/` to `src/app/pages/breadcrumbs.md` ("`/day-schedule?date=YYYY-MM-DD&event=` — one day's steps of all live events in time order, overlap mark, one-page print (plan 851); the timeline helper is `core/utils/event-timeline.util.ts`") and extend the `menu-intelligence/` row with "event-timeline-panel = the day-schedule card under the logistics panel (plan 851)"; add the two new pieces (`app-event-timeline-panel`, `DaySchedulePage`) to the families in `docs/brain/component-families.md` and a line each to `docs/brain/inventory.md`, in the format those files already use (run `node scripts/reuse-lint.mjs --check-registry` → exit 0). — `public/assets/data/dictionary.json`, `src/app/pages/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A8: Two browser checks — write `e2e/ui/851-1.spec.ts` and `e2e/ui/851-2.spec.ts` as in the Done-when, with the existing `signInQa`, `createQaEvent` and `deleteQaEvent` e2e helpers (the overrides argument carries `eventDate`, `startTime`, `serveTime`; each spec deletes what it created in a `finally`, and saves a screenshot to `screens/851-n.png`). 851-1 opens the card, presses "מלא לפי שעת ההגשה" and reads the rows; it does not save. 851-2 creates the two overlapping events on a future date and opens the day page. Run both with `pnpm exec playwright test e2e/ui/851-1.spec.ts e2e/ui/851-2.spec.ts` against the slot seeded with `pnpm run seed:qa`. — `e2e/ui/851-1.spec.ts`, `e2e/ui/851-2.spec.ts`

## Technical Considerations
- Dependencies: plan 833 (`startTime`, `serveTime`, `app-time-field` in the editor, the `events-calendar` route and chip), `app-time-field`, `app-custom-select`, `ConfirmModalService`, `MenuEventDataService`, `menuEventsEnsureLoadedResolver`, `isActiveStage` (`event-stage-ui.util.ts`), `app-page-header`, `app-empty-state`, `app-loader`, the shared tooltip.
- New files needed: `src/app/core/utils/event-timeline.util.ts` and `.spec.ts`, `src/app/pages/menu-intelligence/components/event-timeline-panel/event-timeline-panel.component.{ts,html,scss}`, `src/app/pages/day-schedule/day-schedule.page.{ts,html,scss}`, `e2e/ui/851-1.spec.ts`, `e2e/ui/851-2.spec.ts`.
- Model changes: `timeline?` on `MenuEvent` and the schema.
- Backend / API: none new. The generic data API validates the field through the schema; `server/generated/schemas` is rebuilt by `pnpm run build:schemas` (done by `test:server`), never edited by hand. The timeline is written by the editor's Save like the date, not through a dedicated route, so it needs no server file; the cost is that only people who may save the event edit it (staff change only events they created) — right for a schedule the chef owns.
- Auth and validation: the day route needs login and the `events` module; the schema is the only validation (time regex, 20 steps, field lengths); the page shows only events the server returned, so INV-1 holds.
- Security surface: none — no secret, no new endpoint, text fields are short and rendered as text by Angular, never as HTML.
- Data / migration: none. Existing events have no `timeline`; the panel shows an empty list and the day page falls back to the start and serve times. No migration. Duplicating an event (plan 832) copies a timeline only if 832's copy keeps unknown ordinary fields; this plan does not touch 832.
- Project checks: Hebrew UI strings through `translatePipe` and `dictionary.json`; breadcrumbs, component-families and inventory rows added; Lucide icons used (`clock`, `printer`, `plus`, `trash-2`, `alert-triangle`, `chevron-left`, `chevron-right`) are already registered in `app.config.ts`; page recipe stated; log-query and build checks in Done-when. Shared files with sibling plans (all additive): `menu-event.schema.ts`, `menu-event.model.ts`, `menu-intelligence.page.ts` and `.html`, `app.routes.ts`, `tab-chips.component.ts`, `dictionary.json`, `pages/breadcrumbs.md`, `docs/brain/component-families.md`, `docs/brain/inventory.md` — with 833 (which this plan builds on) and with the wave 2 plans 843–854. Open plans whose scope names `menu-intelligence.page.*`: 770 and 776, 678 and 821; this plan only adds one form control and one panel tag.

## Out of Scope
- A timeline template per event type (the audit asks for one): the built-in offsets apply to every event for now; per-type templates are a follow-up that needs a place to store them.
- Vehicle and driver clash detection, staff clash detection and a load capacity: there is no vehicle or crew-per-event record yet (K-03, plan 852, adds the crew). The day page flags overlapping hours of events only.
- Sending the schedule to the crew by message or email, and a shareable link for people without an account (follow-up after K-03).
- A kitchen or oven capacity view across events and a production-day schedule across events.
- Steps across midnight: every time is a wall-clock time of the event's own date, never converted; a step after midnight is typed by hand on the date it belongs to or left out.
- Showing the timeline on the client's quote or the menu print.
- Showing the day page's overlap mark on the 833 calendar.
- Dragging a step to change its time.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-K.md K-02. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: one built-in set of offsets for every event (prep −6h, loading −2h30, departure −2h, arrival −1h30, setup −1h15, serving 0, teardown +2h, return +3h); the chef edits the steps per event. Per-type templates are left out.
- behaviour: a fill that would put a step before 00:00 or after 23:59 leaves that step out instead of wrapping to another day.
- behaviour: filling over an existing timeline asks first and replaces everything on yes.
- behaviour: the day page marks overlapping hours only; touching ends (one ends at 19:00, the next starts at 19:00) are not an overlap.
- behaviour: an event with no timeline but a start or serve time still shows those times on the day page.
- Evidence: `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); `lint:icons`, `lint:no-native-select`, override-check, plan-ledger-check, breadcrumbs-check, ci-scope-check, log-query -> exit 0; `ng test --include event-timeline.util.spec.ts` -> 13 SUCCESS; full `pnpm run test:ci` -> 4617 pass, 1 failure left of mine-adjacent: `event-copy.util classifies every key of the event schema` (the new `timeline` key is unclassified in `src/app/core/utils/event-copy.util.ts`, outside this plan's scope).
- scope needed: `src/app/core/utils/event-copy.util.ts` — add `'timeline'` to `OCCURRENCE_FIELDS` (a timeline belongs to one occasion, like startTime/serveTime) so plan 832's classification test passes. Not written: escalated.
- behaviour: the overlap chip "חפיפה" shows once per overlapping event (on its first row of the day) — reverse: show it on every row.
- behaviour: a serve time of 23:00 leaves out teardown and return (both fall after 23:59), by the plan's own rule.
- `reuse-lint --check-registry` exits 1 on `missing-path routes/*.js` lines that were there before this plan; none names a plan 851 file.
- [ui] items 851-1 and 851-2: written, not run.
