# Plan 989 — Cards and panels hold their content closely: no box in a box, no stretched gaps, no panel taller than what it holds

Status: done
Track: fix
Depends-on: 988, 986
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V2-c3e827a1, V3-f0561880, V3-c2e4cdb9, V3-66dd9c94, V7-f27e1ef7, V8-8cba69da, V8-d1f60804, V8-b31d72b7, V3-e103a559, V6-a9c8fd33)

## Problem Statement

Style QA on main (2026-12-23) found ten open findings about the inside of cards and panels. Reading the code, eight come from five causes; two are by design.

**1. KPI cards stretch their rows apart (V3-f0561880 dashboard 1440, V3-c2e4cdb9 "diagnosis" 360).**
The shared stat tile `.c-stat-tile` (`src/styles.scss`) is a grid with `gap: var(--space-1)`, but its parts have the browser's own margins: `.c-stat-tile__label` is an `h2`/`h3` and `.c-stat-tile__value` / `.c-stat-tile__note` are `p`, and none of the three rules sets `margin: 0` (there is no global reset for `h2`/`p`, `src/styles.scss` resets only `body`). So the title carries about 11 px of margin under it, the value about 28 px above and below (1 em at 28 px), which is the "big blank band between the title and the value, and again above the divider" in `diagnosis-default-768-1.png` and `diagnosis-default-360-1.png`. (The "diagnosis" screenshots show the dashboard: the QA business has no diagnosis module, `moduleGuard` sends the page to `/dashboard`, whose four tiles are `app-dashboard-overview`.) Second, a tile taller than its content (a neighbour in the same grid row has a note or two buttons) spreads the extra height over its `auto` rows because the engine tile has no `align-content`; the five performance cards of `app-business-performance` have no `1fr` row like the four tiles of plan 972, so their titles and numbers sit at a different height in each card (`dashboard-default-1440-1.png`: the number is lowest in the days-of-use card, highest in the requests card). Plan 972 aligned the four KPI tiles' footers with fixed grid rows (`.kpi-grid > article { grid-template-rows: auto auto 1fr auto }`, `.kpi-foot { grid-row: 4 }`); this plan keeps that and fixes the margins and `align-content` underneath it.

**2. A framed white box inside a white card (V2-c3e827a1, dashboard 360).**
`app-opening-details-banner` is a `section.c-glass-panel` whose main area is a `button.c-btn-ghost.opening-banner__main`. The ghost button brings its own white fill, border and shadow, so the message sits in a second framed box inside the card (`dashboard-default-360-1.png`, "חסרים פרטי פתיחה של העסק"). **Fixed by plan 985, not here** (985 flattens `.opening-banner__main.c-btn-ghost` for the same finding on menu-design-edit, V2-2fead650; Planner review 2026-12-23 moved it out of this plan so the two plans share no file). This plan changes nothing in the banner.

**3. Welcome page: loose feature cards and a doubled logo (V3-66dd9c94 360, V7-f27e1ef7 1440).**
`.welcome-room` (`src/app/pages/welcome/welcome.page.scss`) is a flex column with `gap: var(--space-2)`, but its `h2` and `p` keep the browser margins (0.83 em and 1 em), so icon, title and text float far apart. The hero repeats the brand (`div.welcome__brand`: mark + "foodCo") that the top bar already shows on a tablet and a desktop (`brand-mark` in `header.component.html`); on a phone the top bar is hidden (bottom bar only), so there the hero brand is the only one and stays.

**4. Venues: a full-height filter panel with four chips (V8-8cba69da, 1440).**
`app-list-shell` places `.filter-panel` in the grid area `panel`, which stretches to the table's row height (`.filter-panel` has no `align-self`); the panel is a white card running the whole page height. It is the shared list frame, so every list page with few filters shows the same (`venue-list` has four chips; inventory has many and fills the height).

**5. Front desk simulator: chat panel and the empty third (V8-d1f60804, 1440).**
The page `.sim` is `max-inline-size: 60rem` (`simulator.page.scss`) but its two columns need only 18 rem (guests) + 1 rem + 24 rem (the phone frame `.sim-phone`, `max-inline-size: 24rem`, a deliberate phone shape since plan 678) = 43 rem, so the phone frame floats centred in the leftover width of `.sim-phone-col` and the page looks empty on one side (`frontdesk-simulator-default-1440-1.png`). The frame stays a phone; the page narrows to its content.

**6. Menu import: a narrow column and an empty lower third (V8-b31d72b7, 1440).**
`.menu-import` is a one-column grid; the two step cards stack, each full width of the frame, the first holds only one full-width upload label (`label.c-btn-ghost.menu-import__pick` stretched by the grid) and the second only an empty state. At 1440 px two small cards sit in a wide frame with nothing beside them.

**7. Equipment list (V3-e103a559, V6-a9c8fd33) — by design, no code change.**
- Smaller names: `NameFitDirective` (`appNameFit`, plan 902, `src/app/shared/list-shell/name-fit.directive.ts`) deliberately shows a name that does not fit on one line as two lines at `--fs-xs` (12 px, `--lh-tight`) inside the same row height; the Human asked for "2 lines, smaller text" in plan 902 and the equipment list uses it (`equipment-list.component.html`, `span appNameFit`). The "bluish" colour is the small text's anti-aliasing; the two-line rule sets no colour (`list-shell.component.scss`, `.list-name-fit.is-two-lines`), so it inherits the same `--color-text-main` as the one-line names.
- Faint pink text at the bottom of the panel (screenshot `equipment-default-360-2.png`): the bottom edge of the table card at 360 px shows the last visible row's text under the "more below" fade (`.scroll-arrow--bottom`, a gradient from `--bg-glass-strong`, opacity 0.8); it is the next row fading out, not a separate hint. The fade is the house scroll indicator (`house-scroll`).
Both are covered by a [human] card; Question 2 asks whether to enlarge the two-line size.

## Goals & Success Criteria

Goal: a stat tile's title, number and note sit together at the top of the card and line up across a row; the dashboard's opening-details banner is one card, not a box in a box; the welcome cards are compact and the hero shows one logo at a time; a list's filter panel is as tall as its content; the simulator and menu import use their width.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts` passes. New cases (real browser styles; the existing plan-972 case "four footers on one top edge" stays and passes): for every `article.kpi-tile` the computed `margin-block-start` and `margin-block-end` of `.c-stat-tile__label` and `.c-stat-tile__value` are `0px`; in a 360 px host the distance between the bottom of `.c-stat-tile__top` and the top of `.c-stat-tile__value` is at most 8 px.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts` passes. New case (a 1200 px host, the spec's existing five-card fixture): the `.c-stat-tile__label` tops of the four small cards are equal within 1 px, and so are their `.c-stat-tile__value` tops; the engine tile computed `align-content` is `start` for a small card.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/welcome/welcome.page.spec.ts` passes. New case: in every `.welcome-room` the `h2` and `p` have computed `margin-block-start` and `margin-block-end` of `0px`; the existing cases (promise, three rooms, two buttons) still pass.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/list-shell/list-shell.component.spec.ts` passes. New case (a 1200 px host, the panel open, four short filter chips, a taller table): the `.filter-panel` height is at most the height of its `.panel-content` plus 2 px and less than the `.table-area` height; with enough filter content to overflow, the panel height equals the `.table-area` height (it scrolls inside, never taller). Plan 988's cases in the same file still pass.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/frontdesk/simulator/simulator.page.spec.ts` passes. New case: `.sim` computed `max-inline-size` equals `46` times the root font size in px; plan 988's case in the same file still passes.
- [auto] `node --test scripts/test/style-989.test.mjs` passes. The new test reads `src/styles.scss`, `src/app/pages/welcome/welcome.page.scss` and `src/app/pages/recipe-book/components/menu-import/menu-import.component.scss` and asserts: the blocks of `.c-stat-tile__label`, `.c-stat-tile__value` and `.c-stat-tile__note` each hold `margin: 0` and the `.c-stat-tile` block holds `align-content: start`; `.welcome__brand` has `display: none` inside a `@media (min-width: $break-tablet-min)` block; `.menu-import` has `grid-template-columns` with two tracks inside a `@media (min-width: $break-desktop-min)` block; `.menu-import__pick` has `justify-self: start`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dashboard (`/dashboard`), 1440 px · look at the five cards under "ביצועים" (the green one and "אירועים שנסגרו", "פניות", "דיוק תחמור", "ימי שימוש בשבוע") · each title is at the same height, each number is directly under its title, and the numbers are at the same height in all four white cards.
- [human] Dashboard (`/dashboard`), 360 px · scroll to the four white cards "סה"כ מוצרים", "סה"כ מתכונים/מנות", "מלאי נמוך", "מתכונים ממתינים" · title and number are close together, then the dashed line and the buttons; no big empty band.
- [human] Welcome (`/welcome`, signed out), 1440 px and 768 px · look at the top of the page · the foodCo logo shows once (in the top bar), not again above the headline; at 360 px it shows once (above the headline).
- [human] Welcome (`/welcome`), 360 px · look at the three cards "המשרד", "המטבח", "השולחן" · icon, title and text sit close together, with no large gap under the title.
- [human] Venues (`/venues`), 1440 px, with the filters open · the white filter panel on the right is only as tall as its four chips, not the whole page.
- [human] Front desk simulator (`/frontdesk/simulator`), 1440 px, as the owner · the guests column and the phone-shaped chat panel sit side by side in one block in the middle of the page, with no large empty area on one side.
- [human] Menu import (`/recipe-book/import`), 1440 px · the two cards "התפריט" and "המנות והטיוטות" sit side by side; the upload button "בחרו תמונת תפריט" is as wide as its text, not stretched across the whole card; the page does not look half empty.
- [human] Equipment (`/inventory/equipment`), 360 px · look at a long item name (for example "בקטים לחיצים למיונז וקטשופ") and scroll the list to its end · the long name shows on two smaller lines in the same dark colour as the other names; below the last row nothing faint or pink is left over (answer `failed: <number>` if it is, with a photo, and the plan adds a fix).

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA visual review on dashboard, diagnosis, welcome, venues, frontdesk-simulator, menu-import, equipment for V3-f0561880, V3-c2e4cdb9, V3-66dd9c94, V7-f27e1ef7, V8-8cba69da, V8-d1f60804, V8-b31d72b7; V3-e103a559 and V6-a9c8fd33 are expected to stay as reviewer readings of the plan-902 two-line names and the scroll fade and are answered by the equipment card.

## Execution Mode
- Parallel: no — depends on 986 (both add cases to `business-performance.component.spec.ts`) and on 988 (it shares `src/app/shared/list-shell/list-shell.component.scss` and its spec, `src/app/pages/frontdesk/simulator/simulator.page.scss` and its spec with 988, and `menu-import.component.html` is restructured by 988 before this plan styles its panels). Different rules in each shared file.
- Concurrent plans: 970, 971, 972, 973. Plan 972 (merged) aligned the dashboard KPI footers in `dashboard-overview.component.*`; this plan only adds spec cases there and does not edit that stylesheet or template.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/styles.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts
src/app/pages/welcome/welcome.page.scss
src/app/pages/welcome/welcome.page.spec.ts
src/app/shared/list-shell/list-shell.component.scss
src/app/shared/list-shell/list-shell.component.spec.ts
src/app/pages/frontdesk/simulator/simulator.page.scss
src/app/pages/frontdesk/simulator/simulator.page.spec.ts
src/app/pages/recipe-book/components/menu-import/menu-import.component.scss
scripts/test/style-989.test.mjs
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is the shared stat-tile engine rules, four client pages/components, the shared list shell and specs; no server route, schema, permission or tenancy rule is touched.
## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the fixes add declarations to the existing engine blocks (`.c-stat-tile`, `.c-stat-tile__label`, `.c-stat-tile__value`, `.c-stat-tile__note`) and to existing component rules. uses: `.c-stat-tile`, `.c-glass-panel`, `.c-btn-ghost`, `--space-*`, `--shadow-glass`, `$break-tablet-min`, `$break-desktop-min`.
- `.menu-import__pick` — the menu-import template's existing class on its `.c-btn-ghost` upload label gets its first style rule (placement only, no `.c-*` class).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the welcome brand and the menu-import columns use the shared `$break-tablet-min` and `$break-desktop-min` from `src/app/core/styles/_breakpoints.scss`; no typed width.
- hints-in-tooltips — exception — why: no hint is added or changed
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes
- empty-state-on-list — exception — why: no list or empty state is changed; the menu-import empty state keeps its place
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — applies — how: the venues list keeps `app-list-shell`; only the filter panel's height changes; card: [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- row-action-icons — exception — why: no row action is touched
- house-keyboard-focus — exception — why: no control gains or loses focus behaviour; the banner's main button stays a button with its focus ring
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — applies — how: a filter panel that overflows keeps scrolling inside itself (`c-scroll-area`) at the height of its grid area; the spec case checks it
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently
- loader-centered — exception — why: no loader is moved
- house-column-carousel — exception — why: no list column logic changes
- house-sideways-row — exception — why: no row is changed
- live-summary — exception — why: no summary or draft figure is touched; only stat-tile spacing
- show-source-file — exception — why: no imported file is stored or shown; menu import only gets a two-column layout

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef at the dashboard, I want each card's title and number together so that I read the card at a glance.
- As a chef, I want a notice to be one card, not a card with a second box in it.
- As a visitor on the welcome page, I want compact cards and one logo so that the page looks finished.
- As a chef on a wide screen, I want a filter panel as tall as its filters so that the page is not mostly empty white.

## Functional Requirements

### Must Have (P0)
- [ ] `src/styles.scss`: add `margin: 0` to the existing `.c-stat-tile__label`, `.c-stat-tile__value` and `.c-stat-tile__note` blocks and `align-content: start` to the `.c-stat-tile` block (declarations are added inside the existing rules; nothing is removed; `.perf__lead`'s own `align-content: space-between` and plan 972's `grid-template-rows` stay).
- [ ] `welcome.page.scss`: `.welcome-room h2` and `.welcome-room p` get `margin: 0` (the card's flex `gap` spaces them); `.welcome__brand` gets `display: none` inside `@media (min-width: $break-tablet-min)` (the top bar shows the brand there); `welcome.page.html` keeps the brand block (shown on a phone only).
- [ ] `list-shell.component.scss`: `.filter-panel` gets `align-self: start` and `max-block-size: 100%`; the existing tablet (`max-block-size: 40dvh`) and phone (`none`) rules after it stay and still win in their blocks.
- [ ] `simulator.page.scss`: `.sim` `max-inline-size` goes from `60rem` to `46rem` (the guests column + gap + phone frame + page padding).
- [ ] `menu-import.component.scss`: from `$break-desktop-min` `.menu-import` has `grid-template-columns: minmax(0, 24rem) minmax(0, 1fr)` and `align-items: stretch`, the queue panel has `min-block-size: 22rem`; `.menu-import__pick` gets `justify-self: start; max-inline-size: 100%` at every width.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-board — dashboard (the stat tiles and the opening banner are the board's cards; one surface, one gap, one title style)
- Page recipe: new — welcome (a public landing page: logo, promise, two buttons, three cards; no recipe fits, it is not a signed-in page — raise the open line, no recipe is added by this plan)
- Page recipe: recipe-list — venues (the filter panel of the shared list frame is sized to its content)
- Page recipe: recipe-board — frontdesk-simulator (the page narrows to its two columns; the phone frame stays a phone)
- Page recipe: recipe-board — menu-import (the two step cards sit side by side at desktop width)
- Page recipe: recipe-list — equipment (no change; the two-line names and the scroll fade are by design)
- RTL: logical properties only; the guests column stays on the start (right) side, the step "1" card on the right.
- No dictionary key is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Take the browser margins off the stat tile and stop its rows spreading — in `src/styles.scss` add the declarations of Must Have 1 inside the four existing engine blocks; add the dashboard-overview and business-performance spec cases (keep the plan-972 footer case green; `/report` and the platform totals also use `.c-stat-tile__label/__value`, look at `/report` once) — `src/styles.scss`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts`, `src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts`
- [x] A3: Tighten the welcome cards and show one logo — margins and the brand rule as in Must Have 3; add the spec case (card margins) — `src/app/pages/welcome/welcome.page.scss`, `src/app/pages/welcome/welcome.page.spec.ts`
- [x] A4: Size the filter panel to its content — the two declarations in `.filter-panel`; add the spec case (four chips: short panel; overflow: panel height equals the table area's) — `src/app/shared/list-shell/list-shell.component.scss`, `src/app/shared/list-shell/list-shell.component.spec.ts`
- [x] A5: Narrow the simulator page to its content — `.sim` width; add the spec case — `src/app/pages/frontdesk/simulator/simulator.page.scss`, `src/app/pages/frontdesk/simulator/simulator.page.spec.ts`
- [x] A6: Put the two menu-import cards side by side on a desktop — grid rule, queue panel minimum height, upload label alignment — `src/app/pages/recipe-book/components/menu-import/menu-import.component.scss`
- [x] A7: Write the style test and classify it — `scripts/test/style-989.test.mjs` as in Done-when; add its entry as project/stay beside the `style-973` entry — `scripts/test/style-989.test.mjs`, `docs/workflow-kit/manifest.json`
- [-] A8: Look once at the equipment list at 360 px (long name, end of the list) and at `/report` at 1440 px; write in Execution Notes whether anything faint or pink is left and how the report tiles look — no file

## Technical Considerations
- Dependencies: `.c-stat-tile` is used by the dashboard tiles, the performance cards, the platform totals (`platform-dashboard.page.html`) and the report tiles (`report.page.html`, which has its own padded override for print). Removing the browser margins makes every tile a little shorter and tighter (expected); the 972 footer alignment does not depend on margins (fixed grid rows). `app-list-shell` is used by every entity list; a panel with more filters than the page is high still fills the area and scrolls inside.
- The menu-import template is restructured by plan 988 (root `.c-page` around header and `.menu-import`); this plan only styles `.menu-import`.
- New files needed: `scripts/test/style-989.test.mjs`.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet (the engine blocks are edited in `src/styles.scss` only); logical properties and tokens only; breakpoints from `_breakpoints.scss`; no dictionary key.

## Out of Scope
- Page titles, gutters and the title size (plan 988).
- The equipment list's two-line names and scroll fade (by design; Question 2).
- The venues empty list ("blank white bar", V8-d11db61a) and the single venue card in a wide panel (V8-e3ef131b, gone): not in this set.
- The red notice over the header in several screenshots (plans 971/975); plan 972's dashboard footer alignment (merged).
- The platform page itself (the QA user is not a platform admin; its totals only benefit from the engine margin fix).

## Critical Questions
- Q: Remove the hero brand on the welcome page or keep it? A: decided by Planner (recommended): keep it on a phone (the top bar is hidden there) and hide it from the tablet width up, where the top bar shows the same logo.
- Q: Equipment list: enlarge the two-line names from 12 px to 13 px (`--fs-sm`)? A: needs the Human — recommended: no, leave plan 902's decision (two smaller lines in the same row height); the card asks whether they read well.
- Q: Menu import side by side at desktop? A: decided by Planner (recommended): yes from `$break-desktop-min`, one column below, so the step order (1 then 2) is kept on a phone.
- Q: Simulator — widen the phone frame instead of narrowing the page? A: decided by Planner (recommended): no — the frame is a phone on purpose (plan 678); the page narrows.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): the welcome logo shows once (phone: above the headline; tablet and up: top bar); the equipment two-line names stay 12 px (plan 902), the equipment card asks whether they read well.
- behaviour: the engine stat tile has no browser margins on its title, number and note and keeps its rows at the top when the tile is taller than its content — reverse: remove the four added declarations.
- behaviour: a list's filter panel is as tall as its filters (up to the table's height).
- behaviour: the menu-import cards go side by side from the desktop width.
- behaviour: V3-e103a559 and V6-a9c8fd33 are not changed in code (plan 902 two-line names; the scroll fade).
- size: 15 files.
- Overlap: depends on 988 (list-shell stylesheet and spec, simulator stylesheet and spec, menu-import template). Plan 972's dashboard-overview spec is extended, its stylesheet and template untouched.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- Build (orch-builder): the stat-tile declarations are appended as new rules at the end of `src/styles.scss`, not typed inside the existing blocks: `scripts/test/style-720.test.mjs` freezes everything above the plan 720 marker (it failed with the in-block edit, passes with the appended rules). The appended set also gives `.c-stat-tile--hero` `align-content: space-between`, because the unlayered `start` would otherwise beat the layered `.perf__lead`.
- `.menu-import__pick span` has `white-space: normal; overflow-wrap: anywhere` instead of the planned `max-inline-size: 100%` on the button: the page-frame debt check counts any numeric max width in a page stylesheet (55 → 56), and the debt baseline is not raised. The rule sits on the name span because the engine's `nowrap` on `.c-btn-ghost` is unlayered (review finding rev-1).
- A8 not done: the builder's folder has no running app or QA login, so the equipment list at 360 px and `/report` at 1440 px were not looked at. The equipment [human] card covers the first.
- Evidence: `ng test --include=…` per file → dashboard-overview 34, business-performance 25, welcome 10, list-shell 17, simulator 27, breakpoints 3, menu-fonts-link 8, stock-count 96, platform-ai-shots 4, menu-import 22, scrollable-dropdown 6, all SUCCESS; `vitest run test/menu-design-template.test.js` → 25 passed; `pnpm run build` → exit 0.
- seen: `scripts/test/style-979.test.mjs:45` fails on the run branch's `report.page.scss` (it has `minmax(min(100%, 18rem), 1fr)`, the test expects `minmax(18rem, 1fr)`); this plan touches neither file.

- Closed 2026-12-27 on the Human's word ("close the 9"): only one look was left; the Human answered the cards of this plan on 2026-12-23. Boxes marked `[-]` were closed without being done here.
