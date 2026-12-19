# Plan 959 — Settings usage tab follows the settings recipe: padded titled panels, stat tiles, month list

Status: active
Track: fix
Depends-on: 958
Caused-by: 842
Snapshot: 3e0c26a
Source: the Human, 2026-12-18 — the Settings → Usage tab (`/settings?tab=usage`) is "designed like hell". Faults found from the code on 2026-12-18 (plan 958 names this tab as its example).

## Problem Statement

Plan 842 built the owner's «שימוש» tab with `Page recipe: none`, so it was never built from `recipe-settings`
(`docs/agent/house-style.md`) or the "Depth" look (`.interface-design/system.md`, plan 577). Today:

1. Three `<div class="c-glass-panel">` with no padding: `.c-glass-panel` (`src/styles.scss:491`) carries none, and the
   sibling tabs add it in a local class (`team-tab` `.team-frame`, `business-settings-tab` `.business-form`), so the
   numbers and month rows sit against the white box's edges.
2. The `h2` title is outside every panel; the numbers panel has no title row (`.c-card-head`).
3. The six numbers are a hand-made `dl` grid instead of `.c-stat-tile`; the months are a hand-made list instead of `.c-list`.
4. The empty state (`app-empty-state`) is drawn above a grid of zeros — both show.
5. The download button sits outside every panel; its `justify-self: center` does nothing in a flex column.
6. The period chips are a plain `.c-chip` with `[class.active]`, which has no active look (the plan 958 UI guard now
   refuses this: a period choice is `c-chip c-chip--tab`).

## Goals & Success Criteria

**Primary:** the usage tab reads as two titled, padded panels (numbers, months) built from the recipe's pieces, with
every behaviour of plan 842 kept.

- [auto] `npx ng build` exits 0.
- [auto] `npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts` → all specs pass, 0 failures.
- [auto] `node scripts/scope-check.mjs --recipe --plan=plans/959-usage-tab-follows-the-settings-recipe.plan.md` → `RECIPE: ok`.
- [human] At `/settings?tab=usage`, phone and desktop widths: the numbers are stat tiles inside a titled, padded panel;
  the months are a list in a titled panel; the download button is inside a panel; an empty period shows the empty
  state instead of zeros.
- [human] the list's page with no items · open the page · a message says the list is empty — at `/settings?tab=usage` with a period that had no activity, the empty-state message shows and no zero tiles (empty-state-on-list)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — at `/settings?tab=usage`, inside the numbers panel (loading-and-error-states)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here the tile labels «פעולות שנשמרו», «קריאות AI», «טוקנים» (hints-in-tooltips)
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — the download button while a read runs or after it fails (disabled-explains-why)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — the tile labels (house-tooltip)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — the disabled download button (tooltip-tap-dismiss)
- [human] The Human grades the `behaviour:` decisions in Execution Notes.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/settings/components/usage-report-tab/**
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts
src/styles.scss
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — a template and stylesheet restyle of one tab plus one appended engine variant; no data, route, auth or state change.

## Reuse Check

- `.c-stat-tile--inset` (a stat tile that sits inside a panel: muted fill, no border, shadow or blur) — family: engine-classes — rung: 3 — why: `.c-stat-tile` is a white bordered, shadowed box, and a white box inside a white panel is the "box inside a box" defect of `docs/qa/styleqa-theme.md`; a variant of the existing engine keeps one tile family — uses: .c-stat-tile, --bg-muted
- Usage tab markup — family: engine-classes — rung: 1 — why: built only from existing engines — uses: .c-glass-panel, .c-card-head, .c-stat-tile, .c-list, .c-list--plain, .c-chip--tab, .c-chip-group, .c-form-actions, .c-btn-ghost, --space-3, --space-4

## Adopt Check
- none — why: no new package and no rung-4 piece.

## Defaults

- unsaved-changes-on-leave — exception — why: the tab has no form or typed input; nothing can be lost on leave
- confirm-destructive-action — exception — why: the tab deletes nothing (period chips, retry and a CSV download only)
- loading-and-error-states — applies — how: `app-loader` inside the numbers panel while a read runs; the error message with a retry (`role="alert"`) inside it when a read fails
- hints-in-tooltips — applies — how: the existing `[appTooltip]` on the three tile labels (actions, AI calls, tokens), kept as plan 842 built them
- tooltip-tap-dismiss — applies — how: the shared `[appTooltip]` / `appDisabledWhy` (src/app/shared/tooltip/), unchanged
- house-tooltip — applies — how: the shared `[appTooltip]` (src/app/shared/tooltip/), no new hint and never the browser title
- disabled-explains-why — applies — how: the download keeps `appDisabledWhy` with `usage_download_disabled` while loading or after an error
- one-breakpoint-set — applies — how: no `@media`; the tile grid collapses by `auto-fit` / `min(100%, …)` and the month figures wrap
- anchored-popup — exception — why: the tab opens no popup (tooltips are the shared directive's own placement)
- leave-and-return — exception — why: nothing in the tab leaves the page
- app-list-container — exception — why: the months are a short in-panel `.c-list` inside a settings tab, not a list page
- house-column-carousel — exception — why: the month list has two cells per row (month, wrapping figures); nothing to carousel
- house-sideways-row — exception — why: four period chips wrap in a `.c-chip-group` inside the panel; the settings tab row already uses `app-scroll-rail`
- row-action-icons — exception — why: the month rows have no actions
- live-summary — exception — why: the tab shows a saved server report; there is no draft
- empty-state-on-list — applies — how: the shared empty-state piece (`app-empty-state`) in place of the tiles for an all-zero period; the months panel is hidden when there are no months

## User Stories
- As a business owner, I want the usage numbers and the monthly list laid out like the other settings tabs so that I can read them at a glance on my phone and my computer.

## Functional Requirements

### Must Have (P0)
- [x] The numbers panel has the title row (`.c-card-head` with the `h2`), the period chips, the content and the download button, all inside one padded panel.
- [x] The six numbers are `.c-stat-tile` tiles (label with its tooltip, value) in a grid that is one column on a phone.
- [x] An all-zero period shows `app-empty-state` in place of the tiles (never both).
- [x] The months are a `.c-list` in their own padded panel with a `.c-card-head` title.
- [x] Every signal, output, test id and behaviour of plan 842 stays (period chips, retry, CSV download and its disabled hint, tooltips).

## UI/UX Notes
- Page recipe: recipe-settings — Settings → Usage tab
- Built from the recipe: each group is a `<section class="c-glass-panel usage-panel">` (local class gives `padding: var(--space-4)`), title row `.c-card-head` with `h2.c-card-head__title`; numbers as `.c-stat-tile c-stat-tile--inset`; months as `ul.c-list.c-list--plain`; the download in `.c-form-actions` at the end of the numbers panel.
- States: loading — `app-loader` inside the numbers panel (the chips stay); error — the message and retry inside the numbers panel, `role="alert"`; empty — `app-empty-state` in place of the tiles; phone — panels in one column, the tile grid collapses to one column, the month figures wrap.
- RTL; logical properties only; tokens only. No new dictionary keys (all strings exist from plan 842).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add a stat tile look for tiles inside a panel, so they don't draw a white box in a white box — append `.c-stat-tile--inset` (background --bg-muted, no border colour, shadow or blur) at the end of the stat-tile area appendix — src/styles.scss
- [x] A2: Put the usage tab's numbers, chips and download inside one titled, padded panel built from stat tiles — card head h2, chips c-chip--tab, tiles grid, empty state instead of zeros, download in c-form-actions — src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.html
- [x] A3: Show the months as a list in their own titled, padded panel — ul.c-list.c-list--plain, month name and the three figures per row — src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.html
- [x] A4: Replace the hand-made grid and list styles with panel padding and the tile grid only — usage-panel padding, tiles grid, list columns; remove the dead justify-self rule — src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.scss
- [x] A5: Make the tab's spec prove the new layout, so the old look cannot come back unnoticed — tiles are .c-stat-tile inside a panel with its h2, empty state hides the tiles, months are .c-list rows, download and error sit inside the panel, chips are tab chips — src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts
- [x] A6: Record the new tile variant and the tab's new shape in the registry — engine-classes style pieces, chip family's plan 842 line — docs/brain/component-families.md

## Technical Considerations
- Dependencies: `UsageReportService` (unchanged), `EmptyStateComponent`, `LoaderComponent`, `TooltipDirective`, `DisabledWhyDirective` (unchanged imports).
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: Page recipe (this plan names `recipe-settings`); Reuse Check; Hotspots (`src/styles.scss` append only); Hebrew UI (no new keys). The log-query success criterion does not apply: no app logic or server code changes, only a template, stylesheet and spec.

## Out of Scope
- The other settings tabs and their panels.
- The data the tab shows, the CSV contents and the server report.
- The Settings page header and tab row.
- Showing "12 / 30" in the active-days tile left-to-right (in RTL it may read "30 / 12"; kept as plan 842 built it, raised to the Human).

## Critical Questions
- none

## Execution Notes
- behaviour: tiles inside a panel get a new engine variant `.c-stat-tile--inset` (muted fill, no border or shadow) instead of the plain white tile — the plain tile in a white panel is the box-in-a-box defect named in `docs/qa/styleqa-theme.md`. Alternative: the tiles with no panel around them, which the Human's Done-when rules out.
- behaviour: the period chips become `c-chip c-chip--tab` (the plan 958 UI guard refuses a plain `.c-chip` with `[class.active]`; the tab variant is the one with an active look).
- behaviour: the download button sits at the end of the numbers panel (in `.c-form-actions`), not in its own panel — it downloads those numbers.
- behaviour: loading and error show inside the numbers panel under the chips, so the period chips stay usable while a read runs or after it fails; the months panel shows only with loaded data.
- behaviour: each month row is two cells — the month, then the three figures as "label value" pieces that wrap — instead of four columns, so a phone row does not overflow.
- behaviour: `data-testid="usage-numbers"` now marks the tile grid only, so it is absent for an all-zero period (the empty state replaces the tiles); the panel itself is `usage-panel`.
- Evidence (2026-12-19): `npx ng build` → exit 0 ("Application bundle generation complete"; the budget and NG8102 warnings are in other files and predate this plan). `npx ng test --watch=false --browsers=ChromeHeadless --include=…/usage-report-tab.component.spec.ts` → `TOTAL: 14 SUCCESS` (9 from plan 842, 5 new). `node scripts/scope-check.mjs --recipe --plan=plans/959-usage-tab-follows-the-settings-recipe.plan.md` → `RECIPE: ok (recipe-settings)`; `--deps --caused-by --tags --tests --arch --reuse --adopt --defaults` all exit 0. `node scripts/inventory.mjs` regenerated `docs/brain/inventory.md` with `.c-stat-tile--inset`.
- Not done here: the browser check at phone and desktop widths (`[human]` items) — no dev server or database in this cloud session.
