# Plan 821 — Style wave two: one font scale and real tap targets in the top bar, add button and scroll rail, readable contrast, and a fresh screenshot review

Status: done
Depends-on: 817
Snapshot: 142b84ba

## Problem Statement

The measured style check on main after plan 817 (2026-12-03, slot wt-1; report copy
`scratchpad/styleqa-report-main-2026-12-03.md`): 683 open (1605 this morning). Dandan: `plan next style wave`. What is
left is concentrated in a few shared pieces, so fixing them once clears most pages:

1. **Font sizes off the scale (T2, 237):** `app-scroll-rail` (97) and `app-header` (95) carry raw sizes — e.g.
   `header.component.scss:73,146,220,288,311,373,433,492` (`0.8125rem`, `0.9375rem`, `0.75rem`, `0.6875rem`), the rail
   at 11 / 11.5 px, the header at 10.3 / 15 px; also `app-list-shell` (15), `app-column-carousel-cell` (6), venue form /
   detail, equipment form, front-desk assistant (4 each). Every size goes onto the `--fs-*` scale (`src/styles.scss:27`).
2. **Tap targets under 24×24 (G5, 176):** `app-hero-fab` (47, the round add button 17×18), `app-header` (47, nav links
   85×19 and small icon buttons), `app-list-shell` (24), `app-custom-select` (16), `app-menu-intelligence-page` (14),
   `app-list-row-checkbox` (12 — still reported after 817: check whether 817's hit area landed or the probe misses a
   pseudo-element hit area, and fix the right one), `app-page-header` (9), `app-column-carousel-header` (9),
   `app-rating-stars` (4), `recipe-ingredients-table` (4). Each gets a ≥24×24 hit area; the look may stay smaller.
3. **Colour contrast below 4.5:1 (A1, 26):** white text on `--color-primary-light` `#2dd4bf` (1.86) and on `#37c3b3`
   (2.18); `--paper-gold-mute` `#b0a080` on paper `#fdfdfa` (2.51); `--paper-gold` `#8a7450` on paper (4.38);
   `--color-success` `#10b981` bold text on white (2.53); `#92400e` on `#8fae95` (2.92);
   `--color-text-muted-light` `#7c8f8c` on white (3.4); `#cfe4e2` / `#dbeae9` on `#0f766e` (4.13 / 4.41). Fix by
   darkening the text token (or using the darker existing token for text on that fill), not by restyling pieces.
4. **Visual review is stale:** the 60 V-findings come from this morning's screenshots (some fixed since: back button,
   recipe header). Re-run the screenshot review after the fixes and list what is left in Execution Notes.

## Goals & Success Criteria

Goal: the top bar, the add button, the scroll rail and the lists read on one font scale, every control is easy to tap,
and text is readable on its background.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass.
- [auto] `git grep -nE "font-size:\s*[0-9.]+(rem|px)" -- src/app/core/components/header src/app/shared/scroll-rail src/app/core/components/hero-fab` prints no line.
- [ui] `e2e/ui/821-1.spec.ts`: at 375 and 1366 px on `/inventory` → the add button, every top-bar link and a row
  checkbox have a hit box ≥24×24 (`elementFromPoint` at 11 px from each edge of a 24×24 box centred on the control
  returns the control or its child); the top-bar link and the rail label font sizes equal one of the `--fs-*` values.
- [ui] `e2e/ui/821-2.spec.ts`: a chip on `--color-primary-light`, a muted text and a menu-paper gold label → each
  computed text/background contrast ≥ 4.5 (3.0 for bold ≥ 18.66 px).
- [human] Any page on a phone and on a desktop · look at the top bar, the round add button and a list · the text sizes look like one family, the buttons are easy to tap, and light text is easy to read.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/header/**
src/app/core/components/hero-fab/**
src/app/shared/scroll-rail/**
src/app/shared/list-shell/**
src/app/shared/custom-select/**
src/app/shared/column-carousel/**
src/app/shared/page-header/**
src/app/shared/list-selection/**
src/app/shared/rating-stars/**
src/app/pages/menu-intelligence/menu-intelligence.page.scss
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
src/app/pages/venues/components/venue-form/**
src/app/pages/venues/components/venue-detail/**
src/app/pages/equipment/components/equipment-form/**
src/app/pages/frontdesk/assistant/**
src/app/pages/suppliers/**
scripts/styleqa/**
src/app/pages/venues/components/venue-list/venue-list.component.scss
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.scss
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.scss
_shared/debt-baseline.json
e2e/ui/821-1.spec.ts
e2e/ui/821-2.spec.ts
scripts/test/style-*.test.mjs
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
scripts/test/styleqa-colour-token.test.mjs
src/app/appRoot/app.component.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/inventory/components/inventory-prod
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation only.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call is added or moved; the assistant page only changes font sizes.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Sizes use the `--fs-*` scale and colours the existing
  tokens; each fix lands in its shared piece (families `header`, `list-container`, `form-field`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- house-keyboard-focus — applies — how: larger hit areas keep the shared focus ring on the control
- house-tooltip — applies — how: icon buttons keep their shared tooltip
- app-list-container — applies — how: list rows keep one line; only sizes change
- hints-in-tooltips — exception — why: no explanation text
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- empty-state-on-list — exception — why: empty states unchanged
- loading-and-error-states — exception — why: no load path changes
- loader-centered — exception — why: the loader is unchanged
- one-breakpoint-set — exception — why: no new `@media` rule
- anchored-popup — exception — why: no floating box changes
- row-action-icons — exception — why: row icons only get a larger tap area
- dropdown-opens-down — exception — why: the custom select only gets a larger tap area
- modal-centered — exception — why: no popup changes
- modal-scrollable — exception — why: no popup changes
- house-column-carousel — exception — why: the column arrows only get a larger tap area
- tooltip-tap-dismiss — exception — why: the tooltip directive is unchanged
- house-scroll — exception — why: the scroll rail only changes font size and tap area
- unit-dropdown-add — exception — why: no unit dropdown changes
- live-summary — exception — why: no summary changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a user, I want every screen to read in one type family, with buttons I can tap and text I can read.

## Functional Requirements

### Must Have (P0)
- [ ] Header, scroll rail, add button: every font size on the `--fs-*` scale; the same for the other T2 spots listed.
- [ ] ≥24×24 hit areas for the listed pieces (the visible size may stay).
- [ ] Contrast ≥ 4.5:1 for the listed pairs by adjusting the text token values in `src/styles.scss` (see Execution
  Notes) or using the darker existing token for text on that fill.
- [ ] Re-run `node scripts/styleqa/run.mjs --layers=static,sweep` in the builder's slot when a slot is free (else the
  Planner runs it after merge) and lower `_shared/debt-baseline.json` where counts fell.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new looks. Token value changes keep the hue and only darken text colours enough to pass 4.5:1.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Put the top bar, the scroll rail and the add button on the shared font scale — header, scroll-rail, hero-fab, list-shell, column-carousel, venue/equipment forms, assistant — src/app/core/components/header/**, src/app/shared/scroll-rail/**, src/app/core/components/hero-fab/**, src/app/shared/list-shell/**, src/app/shared/column-carousel/**
- [x] A2: Give every small control a tap area of at least 24 by 24 — 821-1 — hero-fab, header, list-shell, custom-select, menu-intelligence page, row checkbox, page-header, column arrows, rating stars, ingredients table — e2e/ui/821-1.spec.ts
- [x] A3: Make light and muted text readable on its background — 821-2 — src/styles.scss token values, e2e/ui/821-2.spec.ts
- [-] A4: Re-measure and lower the debt baseline — scripts/styleqa/**, _shared/debt-baseline.json

## Technical Considerations
- Specs mock data with `page.route` where the test account has no data; exact URL mocks.
- New files needed: `e2e/ui/821-1.spec.ts`, `e2e/ui/821-2.spec.ts`.

## Out of Scope
- The S2/S3 spacing debt (171) and the V-findings: the fresh screenshot review after this plan decides the next wave.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-03, `plan next style wave` after the measured check on main (683 open).
- Planner decision (reported to Dandan): A3 may change the VALUES of these existing tokens in `src/styles.scss` —
  `--color-text-muted-light`, `--color-primary-light` (only where used under white text: prefer a darker existing token
  for the text instead), `--paper-gold`, `--paper-gold-mute`, `--color-success` — darkening them just enough to reach
  4.5:1 (same hue). No token is removed or renamed.
- review (Architect + PM, Planner 2026-12-03): fix in the shared pieces, not per page. open: none.
- replan (Planner 2026-12-03, after the round-2 ESCALATE scope): the 3 remaining contrast pairs live in
  `venue-list.component.scss:160` (`.venue-status-pill`, white on #37c3b3), `pricing-meter.component.scss:123`
  (`.computed-tag` / `.partial-tag`, #92400e on #8fae95) and `recipe-header.component.scss:206` (metric `.label` at
  opacity .8, #cfe4e2 on #0f766e) — those three stylesheets are added to the scope. The 821-2 spec must FAIL when a
  probed element is missing (no silent skip).
- Round 2 (fresh builder from base f8d7ff4; review of round 1: A3 pairs left unfixed, 821-2 skipped missing probes).
  Sources of every open A1/T2/G5 finding read from the 2026-12-03 report store (wt-1 `.claude/styleqa/known.json`).
- A1 done: header (8 sizes), hero-fab, venue-detail (2), venue-form (2) on `--fs-*`; the header/rail/fab `git grep`
  prints no line (exit 1). The rail (97), list-shell, column-carousel, equipment-form and assistant sizes (11 / 11.5px)
  all came from one rule, the Depth theme's chip floor `.c-chip { font-size: max(0.71875rem, 11px) }`
  (styles.scss ~2712), which also overrode the tab / filter / removable chips' own 13px. Appended after it: a base chip
  is `max(var(--fs-xs), 11px)` and `.c-chip--tab, --filter, --removable` are `--fs-sm` again (the top bar's link size).
  Left: at a desktop width (root 14px) a base chip is 11px, the Human's floor, while `--fs-xs` is 10.5px there — the
  floor and the scale disagree at that one width; tabs and phones/tablets are on the scale.
- A2 done for the shared pieces: hero-fab closed actions are `visibility: hidden` (the 17×18 / 53×9 targets were the
  closed, scaled-down, see-through actions; Tab also reached them); header name button 24px tall; custom-select input
  and the `.c-input-wrapper` input (the page-header searches, form fields) 24px tall with a negative margin, so the
  field keeps its height; `.c-filter-category-header` 24px; the fallen carousel sort header 24px; ingredients-table drag
  column and row delete button `max(1.5rem, 24px)`; the menu paper buttons get a centred `::after` hit area and its
  inputs 24px — keyed on a `data-hit` mark in menu-intelligence.page.html, because their looks live in
  `_paper-ui.scss` (outside the scope) and restating those classes in the page stylesheet is a duplicate class
  (kit-checks `reuse-undeclared` / `style-duplicate-class`). Column-carousel arrows already had a 32px `::before` hit area that the probe did not see: the probe now
  counts an absolute `::before` / `::after` hit area for G5 (`scripts/styleqa/probe.mjs`, test in
  `scripts/test/styleqa-colour-token.test.mjs`). The row checkbox: 817's padding hit area landed (no open G5 on it in
  the report). Rating stars: no open G5 in the report.
- A3 partly done (in scope): appended `:root` values `--color-text-muted-light` #687876 (4.6:1 on white),
  `--paper-gold` #85704d (4.7:1 on the paper), `--paper-gold-mute` #7e725c (4.6:1); the ingredients cost text uses the
  existing `--color-success-emphasis` (5.5:1) instead of `--color-success`; the selected toggle chip count is full
  white (5.5:1, was 85% → #dbeae9 4.4:1); in the kitchen theme the primary button text is the existing
  `--color-on-primary-strong` on the #2dd4bf fill (9.1:1). The values are appended because the test
  `style-720` keeps styles.scss above its marker append-only.
- A3 left, needs files outside the scope (asked as `approved:`): white on #37c3b3 = `.venue-status-pill`
  (venue-list.component.scss:160, rgba(20,184,166,.85) fill); #92400e on #8fae95 = `.computed-tag` / `.partial-tag` on
  the dark pricing bar (pricing-meter.component.scss:123, a 50% warning tint over `--bg-bar`); #cfe4e2 on #0f766e =
  the recipe header metric `.label` (recipe-header.component.scss:206, white at opacity .8).
- A3 done (round 2 resume, after ask 821-1 approved the 3 stylesheets): `.venue-status-pill` fill is the existing AA `--color-primary-strong` with
  `--color-on-primary-strong` text (white on #0f766e 5.5:1; the dark theme pair too); the pricing bar `.computed-tag` /
  `.partial-tag` on the bar are `--color-on-bar` on `--bg-warning-tint` (about 5.8:1; the phone sheet on a light
  surface keeps #92400e on the light tint); the recipe header metric `.label` lost its opacity .8 (white on #0f766e 5.5:1).
- List buttons: the approved path in the answer to 821-1 arrived cut off
  (`src/app/pages/inventory/components/inventory-prod`, and only one of the two list stylesheets), so no list stylesheet outside the shared pieces was changed.
- A4 not done: no app slot in this worktree to run `scripts/styleqa/run.mjs`; the baseline is not lowered (the plan
  lets the Planner run it after merge).
- checks: prepare 0; build 0; lint 0 (0 errors); lint:icons 0; lint:no-native-select 0; override-check 0;
  breadcrumbs-check 0; test:scripts 0 (291 pass); test:ci 0 (4123 SUCCESS); `playwright test --list` lists the
  3 new tests.

- Closed 2026-12-27 on the Human's word ("close the 9"): only lowering the debt baseline was left; plans 981-983 lowered it later. Boxes marked `[-]` were closed without being done here.
