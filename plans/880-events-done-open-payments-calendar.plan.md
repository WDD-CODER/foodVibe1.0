# Plan 880 — Finished events stay visible, open payments in the header, and named event chips in the calendar

Status: draft
Depends-on: none
Snapshot: d52b2a5a

## Problem Statement

Human feedback on cards ⑩ (835) and ⑭ (833), 2026-12-06:

- ⑩ «only after an event's date passed it enters open balances. The button shows a total but clicking it the list comes empty. Wants open payments in the top header navigation. The event disappeared from the events list — must stay, shown as done/executed, even when it is in open payments.»
- ⑭ «on phone: taller day cells, a bit bigger, each event in a container with its name (not a black dot), feels clickable and is clickable; same on bigger screens — see the event name and click it.»

Causes found in the code:

1. `menu-library-list.component.ts` — `filteredEvents_` applies the open-balance filter (`onlyOpenBalance_`) and then the stage filter. The stage filter defaults to `'active'`, which drops `finished` and `not_closed` events (`isActiveStage`). An event whose date passed and whose owner closed it is `finished`, so it is dropped from the list even though `balanceOf_` counts its debt in the button total. Result: total shown, list empty.
2. The same default hides every finished event from the events list, with no way to see it as done unless the user changes the stage filter.
3. The header (`header.component.ts/html`) has no open-payments entry; the only entry is the button inside the events list.
4. `events-calendar.page.scss` — below `$break-phone-max` the day cell is `4rem` high and each event is a `.cal-dot` with the name hidden; the pills are plain links with no container look.

## Goals & Success Criteria

Done when:

- [x] [auto] `pnpm run build` passes.
- [x] [auto] `pnpm exec ng test --include src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts --watch=false` passes, with cases: (a) with the open-balances button on and the stage filter at its default, a finished event with money owed is listed; (b) the default list shows a finished event with a «בוצע» chip and does not show a `not_closed` event; (c) the `?balances=1` query turns the open-balances filter on.
- [x] [auto] `pnpm exec ng test --include src/app/core/engine/event-payments.spec.ts --watch=false` passes, with a case for the new `openBalanceEvents` helper (booked events with balance above 0 only; finished included; overpaid and unpriced excluded).
- [x] [auto] `pnpm exec ng test --include src/app/core/services/open-balance-badge.service.spec.ts --watch=false` passes (count and total from events; zero when the user may not edit money).
- [x] [auto] `pnpm exec ng test --include src/app/core/components/header/header.component.spec.ts --watch=false` passes, with a case: the open-payments item shows count and total and links to `/menu-library` with `balances=1`; it is absent without the money permission or without the events module.
- [x] [auto] `pnpm exec ng test --include src/app/core/utils/event-stage-ui.util.spec.ts --watch=false` passes, with cases for `isListedByDefault`.
- [x] [auto] `node --test server/test/seed-pilot-demo.test.js server/test/seed-qa-business.test.js` passes with the two past events.
- [ ] [ui] `e2e/ui/880-1.spec.ts` on a seeded slot: `/menu-library` lists the past paid event and the past open-payment event with «בוצע»; «יתרות פתוחות» lists the open-payment one; the header item opens the same list; at 390px `/events-calendar` shows each event as a chip with its name, at least 44 px tall to tap, and clicking it opens the event.
- [ ] [human] Phone and desktop look of the calendar chips and the done marker in the list.

## Execution Mode
- Parallel: yes with server-only plans.
- Concurrent plans: 878, 879 (same run pilot-fix2). none known; plan 874 later moves breakpoint values only, so this plan uses the named variables.
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/pages/menu-library/components/menu-library-list/**
src/app/pages/events-calendar/**
src/app/core/components/header/**
src/app/core/engine/event-payments.ts
src/app/core/engine/event-payments.spec.ts
src/app/core/services/open-balance-badge.service.ts
src/app/core/services/open-balance-badge.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/core/utils/event-stage-ui.util.ts
src/app/core/utils/event-stage-ui.util.spec.ts
public/assets/data/dictionary.json
server/scripts/lib/demo-pilot-data.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
e2e/ui/880-1.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/brain/remarks/**
.claude/todo.md
plans/880-events-done-open-payments-calendar.plan.md
src/app/appRoot/app.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/styles/_breakpoints.scss` (named variables), `src/app/core/services/front-desk-badge.service.ts` (the pattern for the new service), `docs/agent/house-style.md` (done style, tooltip), `src/app/core/models/menu-event.model.ts`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the money permission check stays the existing `editMoney` rule (`PermissionService.can('editMoney', { type: 'menuEvents' })`); the header item only reads it.
- INV-2: preserves — no business scoping change; events come from the existing business-scoped data service.
- INV-3: preserves — read-only on events; no write moves to the client.
- INV-6: preserves — the `src/app/**` globs reach *ai* files only by pattern; no AI call is added or moved.

## Reuse Check

- `OpenBalanceBadgeService` (count and total of events that owe money, for the header; file `open-balance-badge.service.ts`) — family: kitchen-state — rung: 3 — why: a root signal service shaped like `FrontDeskBadgeService` and `InboxBadgeService`; it counts event money, which the two existing ones do not.
- `openBalanceEvents` in `src/app/core/engine/event-payments.ts` — family: event-plan — rung: 3 — why: extends the file that already owns `eventBalance` and `isBooked`, so the list and the header use one rule.
- The event chip in the calendar (`c-chip c-chip--tap`, already used by the calendar toolbar) — family: chip — rung: 2 — why: existing chip classes on the existing link; no new `.c-*` class.
- The done marker (the list's stage chip and the house done style `cal-pill--done` / `day-row--done`, and the row class `.event-row--done` for requirement 3) — family: chip — rung: 2 — why: reuses the existing chip and dimming; no new component.

## Adopt Check
- none — why: no package is added.

## Defaults
- one-breakpoint-set: ON — the calendar styles use `$break-phone-max` / `$break-tablet-max` only, no literal widths.
- tooltip: ON — the header item and the done chip use `appTooltip` (house rule); one tooltip source per element.
- ai-knows-now, show-source-file: not triggered (no AI call, no file import).

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories

- As an owner, I open «יתרות פתוחות» and see every event that still owes money, finished or not.
- As an owner, I see an event after its date passed, marked «בוצע», and can still open it.
- As an owner, I see open payments from any page without first opening the events list.
- As a chef on a phone, I see each calendar event as a named, tappable chip.

## Functional Requirements

1. **Open-balances list.** In `filteredEvents_`, when `onlyOpenBalance_()` is on, the stage filter is skipped (every event in `balanceOf_` shows, whatever its stage). The other filters (type, style, date, search) still apply.
2. **Finished events stay listed.** New `isListedByDefault(stage)` in `event-stage-ui.util.ts`: true for every stage except `not_closed`. The stage filter value `'active'` (the URL-omitted default) now means «all except lost»; `isActiveStage` is unchanged for the other callers (stale-price markers, stage chip colour). Pick: the default filter lives in the list component (the `'active'` default and `StageFilterParam`), where it already is; only its rule changes. The dropdown option label changes to the new key `stage_filter_default` («פעילים ובוצעו»); a user can still pick «הסתיים» alone, «לא נסגר» alone or «הכול».
3. **Done style.** A row whose `stage === 'finished'` gets the stage chip text «בוצע» (new key `event_done_chip`, shown next to the existing stage chip, neutral chip colour) and the row dims like `cal-pill--done` (`.is-done` class on the row, opacity 0.6, text still readable; the balance chip keeps its red/amber colour at full opacity). Done and open-balance together: both show.
4. **Open payments in the header.** New root service `OpenBalanceBadgeService` (`src/app/core/services/open-balance-badge.service.ts`): `count_` and `total_` computed from `MenuEventDataService.allMenuEvents_()` through `openBalanceEvents(events, todayIso())`; it calls `ensureLoaded()` once when the user is signed in, the events module is on and `editMoney` is allowed; zero otherwise. The header shows one item (desktop pill row and the phone avatar menu, since the bottom bar lists links by hand) «יתרות פתוחות» with a `c-chip__count` chip of the count, the total in a tooltip, linking to `/menu-library?balances=1`. Hidden when count is 0, the module is off or the user cannot edit money.
5. **Deep link.** The list reads `balances=1` from the query (as it reads `new=inquiry`) and turns `onlyOpenBalance_` on; turning the button off removes nothing from the URL (kept simple).
6. **Calendar chips.** Month view: every event is a chip (`c-chip c-chip--tap cal-pill`) with the event name (ellipsis when long), the time before it when there is one, and a visible border/background so it reads as a button; the `cal-dot` is removed. At `$break-phone-max` and below: day cell `min-block-size` raised from `4rem` to `6.5rem`, the chips stack full width (one per row, at least 2rem tall, `--fs-sm`), name shown (no `display: none` on name/time); the «עוד N» button keeps its tooltip. Above phone: chip look the same, cells keep `5.5rem` min. Week view events already show names; they get the same chip background. Chips stay `routerLink` to `/menu-intelligence/:id`; a finished event's chip stays dimmed (`cal-pill--done`) but readable.

## UI/UX Notes
- RTL: logical properties only (`min-block-size`, `padding-inline`, `inline-size`).
- Header item on phone goes into the avatar menu, next to the notification bell, because the bottom bar is a fixed set of links.
- Tap size on phone at least 44 px for the chip row (house rule `phone tap size`).

## Atomic Sub-tasks

- [x] 880-1: Make the open-balances button list every event that owes money — skip the stage filter while it is on — src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts, src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
- [x] 880-2: Keep finished events in the events list, marked as done — new `isListedByDefault`, «בוצע» chip, dimmed row, new dictionary keys — src/app/core/utils/event-stage-ui.util.ts, src/app/core/utils/event-stage-ui.util.spec.ts, src/app/pages/menu-library/components/menu-library-list/**, public/assets/data/dictionary.json
- [x] 880-3: Share one rule for which events owe money — new `openBalanceEvents` helper used by the list and the header — src/app/core/engine/event-payments.ts, src/app/core/engine/event-payments.spec.ts, src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts
- [x] 880-4: Show open payments in the top header — new `OpenBalanceBadgeService`, header item with count, phone menu entry, `balances=1` deep link — src/app/core/services/open-balance-badge.service.ts (new), src/app/core/services/open-balance-badge.service.spec.ts (new), src/app/core/components/header/**, src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts, dictionary.json, src/app/core/services/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md
- [x] 880-5: Show each calendar event as a named, tappable chip on every screen — taller phone cells, no black dot — src/app/pages/events-calendar/events-calendar.page.html, src/app/pages/events-calendar/events-calendar.page.scss
- [x] 880-6: Add a past event with money owed and a past fully paid event to the demo data — so the pre-check can test the list — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 880-7: Check the whole flow on a seeded slot — e2e/ui/880-1.spec.ts (new)

## Technical Considerations
- `finished` is set by the owner closing the event (`server/routes/events.js` finish route), not by the date passing. Events whose date passed but are not closed were never hidden; they stay as they are (no automatic stage change).
- `balanceOf_` already includes `finished` (`isBooked`); only the list filter order was wrong. Keep `isBalanceRed` (finished with debt is red).
- Header badge runs `ensureLoaded()` for menu events from the header, so the events data loads for owners on every page; the service must not run for users without the module or the money permission (check `ModuleService.has('events')` and `PermissionService.can('editMoney', { type: 'menuEvents' })`).
- Demo data (880-6): `buildPilotDemo` makes three events dated today (`todayEvent`); add `evt_past_open` (stage `finished`, date 5 days before `today`, `pricing.grossRevenue` 10000, `deposit.amount` 3000, one unpaid payment of 7000 with a past `dueDate`) and `evt_past_paid` (stage `finished`, date 9 days before, `grossRevenue` 6000, a paid payment 6000 with `paidDate`), cloned from `corporate` like `todayEvent`. Update the `every(e => e.eventDate === today)` assertion in `server/test/seed-pilot-demo.test.js` to exclude these two ids, and make `seed-qa-business.test.js` count them.
- Breakpoints (checked by `scripts/test/breakpoints-no-literals.test.mjs` inside `pnpm run test:ci`): only `$break-phone-max`, `$break-tablet-max` from `src/app/core/styles/_breakpoints.scss`.

## Out of Scope
- Moving the event-list money column or payment screens (plan 835 stays as is).
- Changing breakpoint values (plan 874).
- Automatically finishing an event when its date passes.
- A dedicated open-payments page (the header item opens the filtered list).

## Critical Questions
- none.

## Execution Notes
- 2026-12-07: drafted from feedback ⑩ and ⑭ (decision `finished stay visible`).
- Step 0 (drift): no commit after d52b2a5a touches a code file this plan changes: ok.
- Evidence: `pnpm run build` → exit 0. `pnpm run lint` → 0 errors, 75 warnings. `pnpm run test:ci` → exit 0, TOTAL: 4907 SUCCESS (the first run had 1 failure of 4907 that did not come back in two more runs). The six spec files (five of Done-when plus the app component) → TOTAL: 101 SUCCESS. `node --test` on the two seed tests → 14 pass, 0 fail.
- UI test for the [ui] item: written, not run (no app or QA login in the builder folder).
- Phone calendar chips stack the time above the name and are 2.75rem (44 px) tall, so a narrow day column still shows the name.
- Review rev-1: `?balances=1` now turns the filter on only when the parameter first appears, so turning the button off stays off while the URL keeps it. Spec of the list → TOTAL: 37 SUCCESS.
- The finished row class is event-row--done, not the is-done of requirement 3: prep-day already styles is-done and the kit check counts a second copy.
- A finished row is dimmed part by part (name, date, column chips), not as one block, so the balance chip stays at full strength.
