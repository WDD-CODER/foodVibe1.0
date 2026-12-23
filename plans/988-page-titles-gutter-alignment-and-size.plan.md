# Plan 988 — Every page title sits inside the page gutter, on the content edge, and clearly bigger than the titles below it

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V6-c837f6f2, V3-5182a4d1, V6-2b45c56e, V3-21d3279e, V3-7e8a9986, V3-3809d240, V5-5dbaa040, V5-f6193bfd, V5-bdce86f4)

## Problem Statement

Style QA on main (2026-12-23, all 52 pages) found nine open findings about where a page title sits and how big it is. Most share two causes: pages that never got the page frame, and one narrow-container rule in the shared page header. Reading the code for each:

**1. Pages with no page frame, so no gutter (V6-c837f6f2, V3-5182a4d1, V6-2b45c56e, V3-3809d240).**
The page frame is `.c-page` in `src/styles.scss` (`padding: var(--page-gutter)`, centred, `max-inline-size: var(--page-max-content)`); bookings, waste, daily-prep, settings and others wrap their page in it.
- Day schedule (`src/app/pages/day-schedule/day-schedule.page.html`, route `/day-schedule`) and events calendar (`src/app/pages/events-calendar/events-calendar.page.html`, `/events-calendar`) start straight with `<app-page-header>` and have `:host { display: block }` only, so the title touches the right screen edge at 360 px (V6-c837f6f2, V6-2b45c56e; screenshots `day-schedule-default-360-1.png`, `events-calendar-default-360-1.png`). The tab chips above them sit in their own rail card, so the title looks "outside". At 1440 px the title ends on the right edge of the 80 rem app column while the chips are centred (V3-5182a4d1, low): the title has no frame, so it does not share a content edge with the panel below it. Wrapping in `.c-page` gives it the same edge as the panel; the chips stay centred in the rail on every page (house look), so nothing else changes for that finding.
- Menu import (`/recipe-book/import`, `src/app/pages/recipe-book/components/menu-import/menu-import.component.html`): the root is `div.menu-import` (a grid, no padding), so the header title and back button sit right under the top bar with no top gap (V3-3809d240, 360 and 1440; `menu-import-default-1440-1.png` shows the title 1 px under the header). `.c-page` gives the 24 px gutter on top and the sides.

**2. A page title that shrinks to the size of the titles below it (V5-5dbaa040, V5-f6193bfd).**
`app-page-header` sets the title to `--fs-xl` (24 px, 20 px on a phone) but a container query `@container page-header (max-width: 640px)` lowers it to `--fs-lg` (`src/app/shared/page-header/page-header.component.scss`, `.ph-title { font-size: var(--fs-lg) }`). The query measures the header's own box, not the screen: on the waste page (`.c-page--narrow`, 48 rem, root font 14 px at 1440 → the header is about 630 px) it fires on a desktop, so the title is 18 px next to card titles of 16 px (`.c-card-head__title`, `--fs-md`) — V5-f6193bfd. On a phone it is 17 px next to the dashboard's section title "ביצועים" (`.perf__title`, `--fs-lg`, 17 px on a phone) — V5-5dbaa040. The "platform" page of that finding is not a bug in the platform page: the QA user is not a platform admin, `platformAdminGuard` sends them to `/dashboard` (`src/app/core/guards/platform-admin.guard.ts`), so the screenshot `platform-default-360-1.png` shows the dashboard header. The cause (the shared header) is real and also covers the real platform list (its title goes through `app-list-shell` → `app-page-header`). The missing subtitle at 360 is by design (`.ph-subtitle { display: none }` up to `$break-phone-max`, plan 352), not changed.

**3. Inventory: title right of the table's edge at 1440 (V3-7e8a9986) and "inset 60 px" at 360 (V3-21d3279e).**
- 1440 (real): `app-list-shell` is a grid `auto minmax(0, 1fr)` with `column-gap: var(--space-5)` (20 px) and the areas `header header / panel table`. A closed filter panel (`.filter-panel.collapsed`: `width: 0; border-width: 0`) still takes its column plus the 20 px gap, so the table card starts 20 px in from the start edge while the header (spanning both columns) does not; the faint vertical line beyond the table's edge is the closed panel's `box-shadow: var(--shadow-glass)` still painting at zero width (`src/app/shared/list-shell/list-shell.component.scss`, `.list-container`, `.filter-panel`, `.filter-panel.collapsed`). Screenshot `inventory-default-1440-1.png`: title ends at x=1245, table card at x=1225.
- 360 (false reading, no code change): the phone header is a wrapping flex row (`list-header-wraps`): filter button, title, count, actions. The filter button (`.open-panel-btn`, 44 px tall via `.ph-end ::ng-deep > *`) is the first item and takes the start edge, so the title starts about 60 px in from the gutter; the title row itself is aligned with the search box and the table card (same `padding-inline: 0.75rem` container). A spec case measures that the first item's start edge equals the table card's start edge at 343 px; if it does not hold the builder stops and reports (nothing is changed for this finding otherwise).

**4. Front desk simulator: section title looks like body text (V5-bdce86f4).**
`.sim-side-title` in `src/app/pages/frontdesk/simulator/simulator.page.scss` is `font-size: var(--fs-base)` (14 px, same as body text) with weight 600, above the empty state. The house section title in a card is `.c-card-head__title` (`--fs-md`, `--fw-semibold`, `src/styles.scss`), which the waste page and the dashboard cards already use.

## Goals & Success Criteria

Goal: on day-schedule, events-calendar and menu-import the page title sits inside the same 16–24 px gutter as the panels (and 24 px under the top bar); the page title is never the same size as a section or card title, on a phone or in a narrow desktop column; the inventory-style list header and the table card start on one edge at 1440 when the filter panel is closed; the simulator's guests title has the card-title look.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/page-header/page-header.component.spec.ts` passes. New cases (real browser styles): a host of `style="width: 343px"` with `titleKey` set and one of `style="width: 630px"` — in both the `.ph-title` computed `font-size` equals the computed value of `--fs-xl` on the host (not `--fs-lg`); the existing crowded-host case (five wide actions at 343 px) still passes (title not squeezed below its current minimum).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/list-shell/list-shell.component.spec.ts` passes. New cases: (a) at a 1200 px host with the filter panel collapsed, the `.list-container` computed `column-gap` is `0px`, the `.table-area` and the `app-page-header` have the same `getBoundingClientRect().right` (RTL: start edge) within 1 px, and the collapsed `.filter-panel` computed `box-shadow` is `none`; (b) with the panel open the `column-gap` is still `20px` and the panel keeps its shadow; (c) at a 343 px host the first `app-page-header` item and the `.table-area` have the same start edge within 1 px (V3-21d3279e: no inset).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/day-schedule/day-schedule.page.spec.ts` passes. New spec file (service stubs for what the page reads; loading state): the host's first element child is `.c-page` and contains `app-page-header`; the `.c-page` computed `padding-inline-start` is not `0px`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/events-calendar/events-calendar.page.spec.ts` passes. New spec file, same two assertions for the events calendar.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts` passes. New case: the host's first element child is `.c-page` and contains both `app-page-header` and `.menu-import`; existing `data-testid` cases unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/simulator/simulator.page.spec.ts` passes. New case: with the owner allowed, `[data-testid="sim-side"] h2` has the class `c-card-head__title` and a computed `font-size` larger than the banner's (`.sim-banner`, `--fs-base`).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Day schedule (`/day-schedule`), 360 px · open the page · the title "לוח יום" has a clear gap from the right screen edge, in line with the cards below it, and is not touching the tab card above.
- [human] Events calendar (`/events-calendar`), 360 px · open the page · the title "יומן אירועים" has the same gap from the right edge; the first letter is not cut.
- [human] Menu import (`/recipe-book/import`), 1440 px and 360 px · open the page · the title "ייבוא מתפריט" and its round back button have a visible gap (about 24 px) under the top bar, and the two cards start in line with the title.
- [human] Waste (`/inventory/waste`), 1440 px · look at the title "פסולת" and the card title "רישום פסולת" · the page title is clearly bigger than the card title.
- [human] Dashboard (`/dashboard`), 360 px · look at the title "לוח בקרה" and the section title "ביצועים" · the page title is bigger and bolder than the section title (answer `not yet` if they still look alike: the section title would then drop a step in a follow-up).
- [human] Inventory (`/inventory`), 1440 px · look at the title "רשימת מוצרים" and the table card below it · the title ends on the same right edge as the table card, with no faint vertical line beyond the table; at 360 px the filter button, the search box and the table card share one right edge.
- [human] Front desk simulator (`/frontdesk/simulator`), 1440 px, signed in as the owner · look at "אורחי בדיקה" above the empty state · it reads as a card title (bigger and bolder than the lines of text under it).

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA on day-schedule, events-calendar, menu-import, inventory, waste, platform, frontdesk-simulator, dashboard for V6-c837f6f2, V3-5182a4d1, V6-2b45c56e, V3-3809d240, V5-f6193bfd, V3-7e8a9986, V5-bdce86f4, V5-5dbaa040; V3-21d3279e is expected to stay as a reviewer reading of the filter button (answered by the inventory card).

## Execution Mode
- Parallel: no — shares `src/app/shared/page-header/page-header.component.scss` with open plan 973 (it edits the `.ph-end` and search rules in the same `max-width: 640px` container query; this plan edits only `.ph-title`), so run it after 973 or rebase over it.
- Concurrent plans: 970, 971, 972 (disjoint). Plan 989 depends on this plan: it shares `src/app/shared/list-shell/list-shell.component.scss`, its spec and `src/app/pages/frontdesk/simulator/simulator.page.scss` (other rules).
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/page-header/page-header.component.scss
src/app/shared/page-header/page-header.component.spec.ts
src/app/shared/list-shell/list-shell.component.scss
src/app/shared/list-shell/list-shell.component.spec.ts
src/app/pages/day-schedule/day-schedule.page.html
src/app/pages/day-schedule/day-schedule.page.spec.ts
src/app/pages/events-calendar/events-calendar.page.html
src/app/pages/events-calendar/events-calendar.page.spec.ts
src/app/pages/recipe-book/components/menu-import/menu-import.component.html
src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
src/app/pages/frontdesk/simulator/simulator.page.html
src/app/pages/frontdesk/simulator/simulator.page.scss
src/app/pages/frontdesk/simulator/simulator.page.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is two shared client pieces (page header, list shell), four page templates and specs; no server route, schema, permission or tenancy rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the three pages join the existing page frame `.c-page`, the simulator title takes the existing `.c-card-head__title`, and the page header keeps its tokens (`--fs-xl`). uses: `.c-page`, `.c-card-head__title`, `--fs-xl`, `--page-gutter`, `--space-5`, `--shadow-glass`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: no new width is typed; the page header keeps its container query and the list shell its existing `$break-*` blocks.
- hints-in-tooltips — exception — why: no hint is added or changed
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — applies — how: the list pages keep `app-list-shell` with `app-page-header`; only the closed-panel gap and the title size change; card: [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- row-action-icons — exception — why: no row action is touched
- house-keyboard-focus — exception — why: no control gains or loses focus behaviour; the markup order is unchanged
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently; the day-schedule and calendar loaders keep their place inside the frame
- loader-centered — exception — why: the loader stays where it is; only a wrapper element is added around it
- house-column-carousel — exception — why: no list column logic changes
- house-sideways-row — exception — why: no row is changed
- confirm-destructive-action — exception — why: no delete or other destructive action is added or changed; only page frames and title sizes
- deleted-product-keeps-recipe-row — exception — why: no product is deleted or unlinked; no recipe row changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a phone, I want every page title to sit inside the screen margin like the cards below it so that no letter touches the edge.
- As a chef, I want a page title to be clearly bigger than the card titles under it so that I see at once which level is which.
- As a chef on a wide screen, I want the list title and the table to end on the same edge so that the page looks tidy.

## Functional Requirements

### Must Have (P0)
- [ ] `day-schedule.page.html` and `events-calendar.page.html`: all content (header, loader, empty states, the panel) sits in one `<div class="c-page">`; the `no-print` class on the day-schedule header stays.
- [ ] `menu-import.component.html`: the root becomes `<div class="c-page" dir="rtl">` holding `app-page-header` and `<div class="menu-import">` with the two panels; no `.menu-import` rule changes (plan 989 changes it).
- [ ] `page-header.component.scss`: inside `@container page-header (max-width: 640px)` the `.ph-title` rule no longer lowers the size (`font-size: var(--fs-lg)` is removed; the base `--fs-xl` stays, which is 20 px on a phone through the phone token step); the title keeps its single line with ellipsis.
- [ ] `list-shell.component.scss`: when the panel is closed the grid has no gap — `.list-container:has(> .filter-panel.collapsed) { column-gap: 0 }` — and `.filter-panel.collapsed` gets `box-shadow: none` (and `backdrop-filter: none`); the open panel keeps today's gap and shadow. The tablet and phone blocks (one column) are unchanged.
- [ ] `simulator.page.html`: the `h2.sim-side-title` also gets `c-card-head__title`; in `simulator.page.scss` the `.sim-side-title` rule (`font-size: var(--fs-base)`, `font-weight: 600`, `color`) is removed.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-board — day-schedule (the page header and its panel share the page frame `.c-page`)
- Page recipe: recipe-board — events-calendar (same)
- Page recipe: recipe-board — menu-import (header and the two cards inside the frame; no card change here)
- Page recipe: recipe-list — inventory and every `app-list-shell` page (the title row and the table card share one start edge when the filter panel is closed)
- Page recipe: recipe-board — waste, dashboard, frontdesk-simulator (only the title size / title class changes; no frame change)
- RTL: logical properties only (`column-gap`, `padding-inline`); the title stays on the inline-start side.
- No dictionary key is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep the page title at its own size in the narrow header — in `page-header.component.scss` remove the `font-size: var(--fs-lg)` line of `.ph-title` inside the `page-header (max-width: 640px)` container query; add the two spec cases (343 px and 630 px hosts) and run the existing crowded-host case — `src/app/shared/page-header/page-header.component.scss`, `src/app/shared/page-header/page-header.component.spec.ts`
- [x] A2: Close the gap of a closed filter panel — in `list-shell.component.scss` add the `:has(> .filter-panel.collapsed)` `column-gap: 0` rule beside `.list-container`, and `box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none` in `.filter-panel.collapsed`; add the three spec cases (closed, open, 343 px start edge) — `src/app/shared/list-shell/list-shell.component.scss`, `src/app/shared/list-shell/list-shell.component.spec.ts`
- [x] A3: Give day schedule and events calendar the page frame — wrap the content of each template in `<div class="c-page">`; create the two specs (stub what each page reads from `MenuEventDataService`, state "loading") — `src/app/pages/day-schedule/day-schedule.page.html`, `src/app/pages/day-schedule/day-schedule.page.spec.ts`, `src/app/pages/events-calendar/events-calendar.page.html`, `src/app/pages/events-calendar/events-calendar.page.spec.ts`
- [x] A4: Give menu import the page frame — restructure the template root as in Must Have; add the spec case — `src/app/pages/recipe-book/components/menu-import/menu-import.component.html`, `src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts`
- [x] A5: Give the simulator's guests title the card-title look — class in the template, rule removed in the stylesheet; add the spec case — `src/app/pages/frontdesk/simulator/simulator.page.html`, `src/app/pages/frontdesk/simulator/simulator.page.scss`, `src/app/pages/frontdesk/simulator/simulator.page.spec.ts`
- [x] A6: Print check of the day schedule — open `/day-schedule` print preview once (or read `@media print` in `day-schedule.page.scss`) and confirm the added frame padding does not push the list off the page; write the result in Execution Notes — no file

## Technical Considerations
- Dependencies: `app-page-header` is on about 35 pages; removing the narrow-size rule makes every title in a narrow header 20 px (phone) or 24 px (a narrow desktop column) instead of 17/18 px. The crowded-host spec guards the list header with five actions at 343 px; the builder also looks at suppliers and menu-library at 360 px once. `app-list-shell` is used by every entity list; the closed-panel change affects only the desktop grid (the tablet/phone blocks use one column).
- Plan 973 (open) edits the same container query for tap sizes; the two edits touch different rules.
- New files needed: `day-schedule.page.spec.ts`, `events-calendar.page.spec.ts`.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet; logical properties and tokens only; no dictionary key.

## Out of Scope
- Card and panel looks (plan 989): dashboard cards, welcome, venues panel, simulator chat panel, menu-import layout, equipment list.
- The scroll-rail arrow size (Human decision 2026-12-23: stays 28 px on a tablet) and the flame button.
- The subtitle that is hidden on a phone (by design, plan 352).
- The red save-failed notice over the header in the platform/dashboard screenshots (plans 971/975).

## Critical Questions
- Q: Should the day schedule and events calendar get the narrow frame (`c-page--narrow`) or the full one? A: decided by Planner (recommended): the full `.c-page` — they are calendars and use the width, like bookings.
- Q: Is a 20 px page title (phone) against a 17 px section title enough? A: decided by Planner (recommended): yes for now, with weight 700 against 600; the dashboard card asks the Human; if `not yet`, a follow-up lowers the section title one step.
- Q: V3-21d3279e (inventory title "inset 60 px" at 360)? A: decided by Planner (recommended): no code change — the filter button is the first item of the row; the spec proves the row shares the table's edge.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): the welcome logo shows once: on a phone above the headline, from the tablet width in the top bar.
- behaviour: the page title keeps one size in a narrow header (container ≤ 640 px) — reverse: restore `font-size: var(--fs-lg)` in the container query.
- behaviour: a closed list filter panel takes no column gap and paints no shadow.
- behaviour: V3-21d3279e and the missing phone subtitle (part of V5-5dbaa040) are not changed in code (false reading / by design); V3-5182a4d1 is answered by the page frame (chips stay centred, as on every page).
- size: 13 files.
- Overlap: open plan 973 edits `page-header.component.scss` (different rules); plan 972 is merged-pending and touches none of these files; 989 shares list-shell and the simulator stylesheet (989 depends on this plan).
- cause note: Caused-by unknown — found by Style QA, not by a card.
- Builder (2026-12-23): A2 — `column-gap: 0` alone left the table 16 px off the header: the closed panel's hidden scroll arrows kept the column an icon wide. The rule that hid them (tablet block only) now applies at every width.
- Builder: the list-shell panel cases run in an iframe of 1200 px / 343 px (the headless window is narrower than the desktop breakpoint, so they passed without testing anything); the open gap is checked as `--space-5` = 1.25rem (20 px at a 16 px root, 17.5 px on desktop).
- A6: read `@media print` in `day-schedule.page.scss` — it flattens `.day`; `.c-page` adds only its gutter padding and a max width, so the list reflows inside the page and nothing is pushed off. Read, not print-previewed.
- Not done: the one-off 360 px look at suppliers and menu-library (no running app or QA login here); the crowded-header spec passes.
- Evidence: page-header spec 7/7, list-shell 15/15, day-schedule 1/1, events-calendar 1/1, menu-import 22/22, simulator 26/26, receiving 14/14, `node --test scripts/test/style-973.test.mjs` 5/5; `pnpm run build` completed.
