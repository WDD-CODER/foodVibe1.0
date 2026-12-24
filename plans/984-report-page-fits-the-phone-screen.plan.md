# Plan 984 — The report page fits a phone screen: the monthly table scrolls inside its panel and no panel runs past the edge

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V6-15b63037, V6-f2d6c49f, V6-97c85aae)

## Problem Statement

Style QA on main (2026-12-23) found three phone-width defects on the report page (`/report`, component `app-report-page`, `src/app/pages/report/`). All three come from one cause in the page's own markup and styles, plus one smaller one in the front-desk block.

**1. The whole page slides sideways at 360 px (V6-15b63037, high).** The reviewer saw the tiles and panels start about 128 px from the left edge and run past the right edge (`report-default-360-2.png`). The cause is the monthly trend table (`<table class="c-table c-table--compact trend">` in `report.page.html`, panel `.report__trend`): it has one column per month (6 by default, up to 12) and each cell holds a bar with `min-inline-size: var(--space-8)` plus `--space-4` padding on each side, so the table is far wider than a 360 px panel. It sits directly in the panel, with no scrolling wrapper, so its overflow is the page's overflow and the page scrolls sideways. The 128 px shift in the screenshot matches the sideways scroll the same run measured and now lists as gone, `L1-95c581e8` ("app-root sticks out 116px past the inline-start edge"); that finding is not a separate defect. Other pages that hold a wide table put it in a wrapper with `overflow-x: auto` (`.diag-report__wrap` in `src/app/pages/diagnosis/components/diag-report/diag-report.component.scss`); the house default `house-sideways-row` names "a data table that is wider than the screen" as the one allowed exception to the arrow rail, so the wrapper is the right piece.

**2. The reception panel's labels are cut off (V6-f2d6c49f, high).** The same sideways shift hides the labels at the right edge (`report-default-360-3.png`). There is also a real, small overflow in the block itself: `.report__fd` is a grid of `repeat(auto-fill, minmax(18rem, 1fr))` and its rows give the label `min-inline-size: 12rem`. At 360 px the panel's inner width is 360 − 2 × `--space-4` (page padding) − 2 × `--space-5` (panel padding) − 2 px border = 286 px, under the 288 px of one track, so the panel overflows by 2 px even with the table fixed.

**3. The check cards touch the card edge and their text is cut off (V6-97c85aae, medium).** The cards under "כדאי לבדוק" are `<article class="c-glass-panel finding">` and `.finding` has no style anywhere (`grep` in `src/` finds no rule), and `.c-glass-panel` has no padding, so the text sits on the card edge (`report-default-360-4.png`). The same reading at 1440 px was `V3-f56a7587`, now listed as gone because the reviewer did not repeat it; the missing padding is still in the code, so this plan fixes it for every width.

Not fixed here, with the reason:
- `P1-84c88c40` (28 px scroll-rail arrow at 600 px): shared `app-scroll-rail`; the Human decided (2026-12-23) that the arrows stay 28 px on a tablet.
- `S3-5a040396`, `S3-fc7e9b53`, `S3-7c26715c`, `S3-bce56d31` (print sizes `9pt`, `14pt`, `11pt` ×2 in the `@media print` block of `report.page.scss`): print sizes are in points on purpose, the project has no print font tokens, and seven print files have the same finding. Mapping them to screen tokens would change the A4 one-page fit of the printout. A question for the Human is in Critical Questions.
- The gone 1440 readings (`V3-385ad0a6`, `V5-6d9b7168`, `V7-ac1d91e8`, `V8-f7d60012`): not seen this run; the front-desk padding was fixed by plan 979.

## Goals & Success Criteria

Goal: at 360 px (and every phone and tablet width) the report page never scrolls sideways; the monthly table scrolls inside its own panel; the reception labels and values are fully visible; the check cards have a normal inner padding.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/report/report.page.spec.ts` passes. New cases, with the page in a 360 px wide host (`dir="rtl"`, a 6-month report with a front-desk block and one finding): (a) the host's `scrollWidth` is not larger than its `clientWidth` and each of `.report__since`, `.report__trend`, `.report__frontdesk`, `.report__findings` has its right and left edge inside the host's (within 1 px); (b) the trend table's wrapper `[data-testid="report-trend-scroll"]` has `scrollWidth` larger than `clientWidth` and a computed `overflow-x` of `auto`; (c) `.report__fd` does not overflow its panel (`scrollWidth` ≤ `clientWidth`) and a `.finding` card has a computed `padding-inline-start` of at least 16 px.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Report (`/report`), 360 px · open the page as the business owner and scroll down the whole page, then try to drag it sideways · the page does not move sideways; the tiles, the "מגמה חודשית" panel, the "קבלה ופניות" panel and the "כדאי לבדוק" cards all have the same gap from both screen edges.
- [human] Report (`/report`), 360 px · in the "מגמה חודשית" panel swipe the table sideways · the table moves inside its panel and the row names stay readable at the start; choose "12 חודשים" above and swipe again · the same, with more months.
- [human] Report (`/report`), 360 px · look at the "קבלה ופניות" panel and the "כדאי לבדוק" cards · every label and its number are fully visible, and the text of each check card has space from the card's edge.
- [human] Report (`/report`), 1440 px · look at the same three blocks and press "הדפסה" (print preview) · nothing looks different from before except the check cards now have an inner gap; the printed page still fits on one A4 sheet.

Re-checked by (Phase 3, run by the loop, not the builder): `node scripts/styleqa/run.mjs --layers=static,sweep --pages=report` for the L1 ids (`L1-95c581e8`, `L1-631f9158`, `L1-61edbdd8` stay gone), and the loop's Style QA visual review on `report` at 360 for V6-15b63037, V6-f2d6c49f and V6-97c85aae.

## Execution Mode
- Parallel: yes — shares no file with plan 985 (it touches `http-storage.adapter.ts` and the opening-details banner, nothing under `src/app/pages/report/`).
- Concurrent plans: 985.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/report/report.page.html
src/app/pages/report/report.page.scss
src/app/pages/report/report.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is the template, stylesheet and spec of one client page; no server route, schema, permission or tenancy rule is touched, and the report's data and the owner-only rule are unchanged.

## Reuse Check

- new class `.finding` (page-local rule on the existing `finding` class in the template; nothing similar found) — no new component, util, pipe, service or `.c-*` class: the table gets one page-local wrapper class `report__table-wrap` (the same pattern as `.diag-report__wrap`), and the cards get a rule on the existing local class `finding`. uses: `.c-glass-panel`, `.c-table`, `.c-table--compact`, `--space-1`, `--space-4`, `--space-5`, `--bg-glass-strong`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: no `@media` width is added; the fixes use `min()` and `overflow`, and the print block keeps `@media print`.
- house-sideways-row — exception — why: the wrapper holds a data table wider than the screen, the case the default itself names as the exception (no arrow rail around a table).
- house-scroll — exception — why: the wrapper scrolls sideways (a data table), not up or down; no block scrolls vertically.
- hints-in-tooltips — exception — why: no hint or tooltip is added or changed
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form, route or guard changes
- empty-state-on-list — exception — why: no list or empty state is touched (the page keeps its own empty and forbidden states)
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: the page is not a list page; the table is a read-only trend table
- row-action-icons — exception — why: no row action exists
- house-keyboard-focus — exception — why: no control gains or loses focus behaviour; the wrapper is not focusable
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a business owner reading the report on my phone, I want the page to stay put when I scroll so that I can read every number without dragging the screen.
- As an owner, I want to swipe the monthly table inside its panel so that I can compare months without losing the rest of the page.
- As an owner, I want the reception labels and the check cards fully visible so that I can trust what I read.

## Functional Requirements

### Must Have (P0)
- [ ] The trend table sits in `<div class="report__table-wrap" data-testid="report-trend-scroll">` inside the `.report__trend` panel; `.report__table-wrap` has `overflow-x: auto`, `min-inline-size: 0` and `scrollbar-width: thin`, so the table's width never widens the page.
- [ ] `.report__fd` uses `grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr))` and the row label `dt` uses `min-inline-size: min(12rem, 100%)`, so a panel narrower than one track gives the track the panel's width.
- [ ] `.report .finding` has `padding: var(--space-4)`, `min-inline-size: 0`, `overflow-wrap: anywhere` and its two paragraphs have `margin: 0` with a `--space-1` gap, so the text is inset from the card edge and wraps inside it at every width.
- [ ] `@media print` keeps the printout as today: `.report__table-wrap` gets `overflow: visible` and `.finding` keeps its padding (the existing rule that hides finding cards from the fourth on stays).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-board — report (overview page; its panels, tiles and cards keep one gutter at every width, the one table scrolls inside its own panel)
- RTL: logical properties only (`overflow-x`, `min-inline-size`, `padding`, `inline-size`); the table keeps its RTL column order (earliest month at the start).
- No dictionary key is added or changed.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write the three new spec cases first and run them against the unchanged page; they must fail (the table's overflow reaches the host) — write the result in Execution Notes. Use a 6-month `report()` with a front-desk block (the file's existing `report()` and `frontDesk()` helpers; build `series` with six months for every metric) in a `div` host of `inline-size: 360px` with `dir="rtl"`; cases (a), (b), (c) as in Done-when — `src/app/pages/report/report.page.spec.ts`
- [x] A2: Wrap the trend table — in `report.page.html` put `<div class="report__table-wrap" data-testid="report-trend-scroll">` around `<table class="c-table c-table--compact trend">` (inside the `report__trend` section, after the `h2`) — `src/app/pages/report/report.page.html`
- [x] A3: Style the wrapper and the print rule — in `report.page.scss` add `.report__table-wrap { overflow-x: auto; min-inline-size: 0; scrollbar-width: thin }` beside the other `.report__…` rules, and `.report__table-wrap { overflow: visible }` inside the existing `@media print` block — `src/app/pages/report/report.page.scss`
- [x] A4: Make the reception block fit a narrow panel — change `.report__fd` `grid-template-columns` to `repeat(auto-fill, minmax(min(100%, 18rem), 1fr))` and `.report__fd-row dt` `min-inline-size` to `min(12rem, 100%)`; add `min-inline-size: 0` to `.report__fd-row` — `src/app/pages/report/report.page.scss`
- [x] A5: Give the check cards their padding — add `.report .finding { display: flex; flex-direction: column; gap: var(--space-1); min-inline-size: 0; padding: var(--space-4); overflow-wrap: anywhere; p { margin: 0 } }` (nest it in the existing `.report` block as `&__findings .finding` if the stylesheet's style prefers it) — `src/app/pages/report/report.page.scss`
- [x] A6: Run the three cases again, then `pnpm run build` and the log query; if case (a) still fails after A2–A5, find the next element that is wider than the host (log each child's `getBoundingClientRect()` in the failing case), fix it inside the scope above or ask for `approved: <path>` — `src/app/pages/report/report.page.spec.ts`

## Technical Considerations
- Dependencies: `app-report-page` is a route component (`/report`, owner-only, `authGuard`); the dashboard's "report_open_full" link opens it. Plan 980 (print chip in a 4-cell grid) and plan 979 (front-desk panel padding) already changed this stylesheet and are on main.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet (`report__table-wrap` and `finding` are page-local); logical properties and tokens only; no typed `@media` width; no dictionary key.

## Out of Scope
- The print point sizes (`S3-5a040396`, `S3-fc7e9b53`, `S3-7c26715c`, `S3-bce56d31`) — see Critical Questions.
- The scroll-rail arrow size at 600 px (`P1-84c88c40`) and every other shared-component finding of the report page's sweep (top bar, hero button): decided or covered by other plans.
- A sticky first column in the trend table (the row names staying while the months scroll) — a possible later improvement; the card for the table only asks that the names stay readable.
- The report's numbers, formats and the owner-only rule.

## Critical Questions
- Q: Should the print sizes in points (`9pt`, `11pt`, `14pt`) become tokens? A: for the Human (recommended: no — leave them; a printed A4 page is measured in points, there is no print token, and changing them could push the report onto a second sheet; accept the four `S3` ids as known).
- Q: Scroll the table inside its panel, or let the months fall into fewer columns on a phone? A: decided by Planner (recommended): scroll inside the panel, as `.diag-report__wrap` does and as the house default allows for a data table; six months of bars side by side is the point of the table.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): the four print font sizes of the report stay as they are (one printed page).
- behaviour: the table scrolls inside its panel on every width; at desktop it fits and shows no scroll bar.
- behaviour: the check cards get a padding at every width (the 1440 px finding `V3-f56a7587` was marked gone, but the code had no padding).
- behaviour: no change to the printed report except the wrapper's `overflow: visible` and the card padding.
- decision for the builder: the shift in `report-default-360-2.png` is a screenshot taken while the page was scrolled sideways (116–128 px); the root cause was found by reading the markup, not measured in a browser, so A1 must show the failing case before any style is changed.
- size: 3 files.
- Overlap: plan 985 (opening-details banner, `http-storage.adapter.ts`) touches none of these files. Plans 979 and 980 already edited `report.page.scss`; both are merged.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- A1 evidence: ng test report.page.spec.ts on the unchanged page → 3 FAILED (wrapper null, card padding 0, overflow). After A2–A5 → 16 of 16 SUCCESS.
- pnpm run build → exit 0; kit-manifest-check → 0; log-query → SKIP no database. lint, override-check, lint:icons, lint:no-native-select, plan-ledger, breadcrumbs, ci-scope were refused by the shell hook as whole-suite commands: left to the gate.
