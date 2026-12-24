# Plan 998 — Remove the redundant page headers on the dashboard, its settings tab and the waste page

Status: draft
Track: fix
Depends-on: 995
Caused-by: unknown
Snapshot: ecd14120df977acf740b1e6abfb05a2ade9849f0
Source: the Human's card replies on run style-fixes-1, 2026-12-23 ("this is redundant in the dashboard and meta-data, remove the header component"; card ⑱ waste: "remove the header container in this route, it's redundant")

## Problem Statement

Three screens open with a page header that repeats what the screen already says:

- **Dashboard overview** (`/dashboard`): `dashboard-overview.component.html` line 2 draws `<app-page-header titleKey="dashboard" subtitleKey="dashboard_subtitle" />` ("לוח בקרה" plus a subtitle) above the cards.
- **Dashboard settings tab** (`/dashboard?tab=metadata`, also reached from `/command-center`): `dashboard.page.html` mounts `<app-dashboard-header>`, whose only content is `<app-page-header [titleKey]="titleKey_()" />`. The component mounts only on this tab: its own comment says so, and `grep -rn "app-dashboard-header" src` finds that one use.
- **Waste** (`/inventory/waste`): `waste.component.html` line 2 draws `<app-page-header titleKey="waste_title" />` ("פסולת") right above the card "רישום פסולת".

The Human's decision (2026-12-23) is to remove the header component from all three. The pages keep their heading for screen readers as an `h1` with the existing `.visually-hidden` class (`src/styles.scss`), so the page still has a level-1 heading and the order of headings does not jump.

## Goals & Success Criteria

Goal: the dashboard overview, the dashboard settings tab and the waste page show no page header. `DashboardHeaderComponent` is deleted. Each page keeps one hidden `h1` with the same text as before.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/**/*.spec.ts --include=src/app/pages/inventory/components/waste/waste.component.spec.ts` passes, with these new cases: (1) the overview renders no `app-page-header` and exactly one `h1.visually-hidden` whose text is the `dashboard` translation; (2) the dashboard page on `activeTab` `metadata` renders no `app-page-header` and no `app-dashboard-header`, and has one `h1.visually-hidden` with the `metadata_manager` translation; (3) the waste component renders no `app-page-header`, and its first visible block is `[data-testid="waste-form"]`, with one `h1.visually-hidden` holding the `waste_title` translation.
- [auto] `grep -rn "DashboardHeaderComponent\|app-dashboard-header" src` prints nothing.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dashboard (`/dashboard`), 360 px and 1440 px · open the page · there is no "לוח בקרה" title and no subtitle line; the page starts with its first card, with the usual gap under the top bar.
- [human] Dashboard settings tab (`/dashboard?tab=metadata`), 360 px and 1440 px · open the tab · there is no title above the section chips (phone) or the first card (computer); the chips and cards start at the usual gap under the top bar.
- [human] Waste (`/inventory/waste`), 360 px and 1440 px · open the page · there is no "פסולת" title; the card "רישום פסולת" is the first thing on the page, with the usual gap under the top bar.

## Execution Mode
- Parallel: no. Depends on 995, which changes `waste.component.ts` and its spec; this plan runs after 995 on the same run branch.
- Concurrent plans: none.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/dashboard/dashboard.page.html
src/app/pages/dashboard/dashboard.page.ts
src/app/pages/dashboard/dashboard.page.scss
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/dashboard/components/dashboard-header/**
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
src/app/pages/inventory/components/waste/waste.component.html
src/app/pages/inventory/components/waste/waste.component.ts
src/app/pages/inventory/components/waste/waste.component.scss
src/app/pages/inventory/components/waste/waste.component.spec.ts
src/app/pages/breadcrumbs.md
docs/brain/inventory.md
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. Three templates lose a header, and one page-local component is deleted. No route, server, schema, permission or tenancy rule changes.

## Reuse Check

- none — nothing new. The plan removes one component (`DashboardHeaderComponent`) and reuses the existing `.visually-hidden` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: no media query is added
- hints-in-tooltips — exception — why: no hint is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic changes
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no row action is touched
- house-keyboard-focus — exception — why: no control is added or removed (the removed headers hold no button)
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: no tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: no screen loads differently
- loader-centered — exception — why: no loader is touched
- leave-and-return — exception — why: none of the three headers had a back button

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want the dashboard, its settings tab and the waste page to start with their content, not with a title that repeats what I already see.

## Functional Requirements

### Must Have (P0)
- [ ] Dashboard overview: the `app-page-header` line is replaced by `<h1 class="visually-hidden">{{ 'dashboard' | translatePipe }}</h1>`. The `PageHeaderComponent` import goes if nothing else in the component uses it. The gap under the top bar stays the same: check the overview's first block and add the page's normal top spacing if the header carried it.
- [ ] Dashboard settings tab: `<app-dashboard-header …/>` is replaced by `<h1 class="visually-hidden">{{ 'metadata_manager' | translatePipe }}</h1>`, and the import goes from `dashboard.page.ts`. The folder `components/dashboard-header/` (4 files) is deleted. `src/app/pages/breadcrumbs.md` and `docs/brain/inventory.md` / `component-families.md` lose any line naming it.
- [ ] Waste: the `app-page-header` line is replaced by `<h1 class="visually-hidden">{{ 'waste_title' | translatePipe }}</h1>`, and the import goes if unused. The card keeps the same gap from the top bar.
- [ ] Specs: the three cases of the first Done-when line. Existing cases that looked for the header are changed, not deleted.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-board — dashboard overview (`/dashboard`)
- Page recipe: recipe-settings — dashboard settings tab (`/dashboard?tab=metadata`)
- Page recipe: recipe-form — waste (`/inventory/waste`)
- The recipe's page header is dropped on these three pages by the Human's decision of 2026-12-23. The hidden `h1` keeps the heading for screen readers.
- No dictionary key is added. `dashboard_subtitle` becomes unused and stays in the dictionary (append-only hotspot).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Drop the title and subtitle from the dashboard overview, keeping a hidden heading for screen readers — src/app/pages/dashboard/components/dashboard-overview/*
- [x] A2: Drop the settings tab's header and delete the dashboard header component it was the only user of — dashboard.page.html/.ts, components/dashboard-header/, breadcrumbs and inventory lines
- [x] A3: Drop the waste page's title so the waste card is the first thing on the page — src/app/pages/inventory/components/waste/*
- [x] A4: Cover the three pages with specs that find no page header and one hidden heading — the three spec files

## Technical Considerations
- `e2e/ui/*.spec.ts` files that look for "לוח בקרה" or "פסולת" as a visible heading are not run by the builder. List any you find (`grep -rln "לוח בקרה\|פסולת" e2e`) in Execution Notes, so the Planner can update them.
- Style QA's page map (`docs/qa/styleqa-pages.json`) is not changed. The sweep may report a missing visible `h1` as a finding; that is accepted by the Human's decision.
- Project checks: log-query Done-when item present; signals only; `inject()`; logical properties; single quotes, no semicolons, no `any`.

## Out of Scope
- Page headers on any other page.
- The dashboard's tab chips and the top bar.

## Critical Questions
- Q: Does "the header component" on the dashboard mean the overview's title as well as the settings tab's? A: decided by Planner: yes, both (the Human named "the dashboard and meta-data"). The Human can narrow it to the settings tab only before the run.
- Q: Keep a heading for screen readers? A: decided by Planner (recommended): yes, a hidden `h1` with the old text.

## Execution Notes
- behaviour: the three pages keep a hidden `h1` with the old title text, so screen readers still announce the page.
- behaviour: the overview's subtitle is gone with its header, not moved elsewhere.
- size: about 14 files (4 deleted).
- Runs on the run branch `orch/style-fixes-1` after 995. Plans 988 and 989 (merged there) changed page titles and dashboard cards; this plan builds on their result.
- evidence: `ng test` with the Done-when includes → exit 0, TOTAL: 146 SUCCESS; `platform-dashboard.page.spec.ts` → 32 SUCCESS.
- evidence: `grep -rn "DashboardHeaderComponent\|app-dashboard-header" src` → no output (exit 1); `pnpm run build` → output written to `dist/food-vibe1.0`.
- The settings-tab spec checks the metadata layout's children (`h1`, `app-metadata-manager`) instead of naming the deleted selector, so the grep stays empty.
- No line in `breadcrumbs.md`, `inventory.md` or `component-families.md` named the deleted component, so they are unchanged.
- The removed headers added no top spacing of their own (the hidden `h1` is absolutely positioned and takes no flex gap), so no spacing rule was added.
- e2e files with these texts: `e2e/ui/620-2.spec.ts:17` (heading "לוח בקרה"; the hidden `h1` still has that role and name), `e2e/ui/862-1.spec.ts` (only the save button and toast texts).
- `scripts/test/style-979.test.mjs` "the front-desk panel is padded and spread" fails on a front-desk style this plan does not touch.
