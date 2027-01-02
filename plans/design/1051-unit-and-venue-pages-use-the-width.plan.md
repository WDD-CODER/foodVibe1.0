# Plan 1051 — The production unit and venue pages use a big screen's width, and three card remarks

Status: draft
Track: design
Depends-on: 1049
Caused-by: 1049
Snapshot: b7677d44

## Problem Statement

The Human checked the run `rows-shared` on 2026-12-31 and remarked:

- `/dashboard`: the title "ביצועים" above the numbers is redundant.
- `/inventory/reorder`: the word "קבעתם" sits inside the quantity field and covers the start of the number.
- `/production-units/:id`: under each product the event's amount is written again beside its name; only the event's name belongs there.
- `/production-units/:id` and `/venues/view/:id` waste most of a big screen: one narrow column, or cards of uneven width with empty space beside them.

## Goals & Success Criteria

**Primary:** both pages use a computer screen with columns and a tablet with a dense grid, and the three remarks are gone.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/production-units/production-units.page.spec.ts --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts --include=src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts --include=src/app/pages/venues/components/venue-detail/venue-detail.component.spec.ts` passes.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [ui] `/production-units/:id` and `/venues/view/:id` at 360, 390, 600, 768, 1024, 1440 and 1920 px · open the page · nothing scrolls sideways (`e2e/ui/1051-1.spec.ts`).
- [human] `/production-units/:id` on a computer · compare with the approved mockup · the supplier cards sit in 2 columns, 3 on a large screen; below 1024 px they are a dense grid; under a product only the event names show.
- [human] `/venues/view/:id` on a computer · compare with the approved mockup · details in a narrow column, menus and videos in a wide one; below 1024 px a dense grid.
- [human] `/inventory/reorder` · type a long number in "להזמין" · the whole number shows, and "קבעתם" stands after the unit; clicking it brings the suggestion back.
- [human] `/dashboard` · look above the numbers · no title "ביצועים"; the report link and the period buttons are still there.
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/production-units/**
src/app/pages/venues/components/venue-detail/**
src/app/pages/inventory/components/reorder/**
src/app/pages/dashboard/components/business-performance/**
src/app/core/directives/**
public/assets/data/dictionary.json
e2e/ui/1051-1.spec.ts
docs/app-guide/production-units.md
docs/app-guide/venue-detail.md
docs/app-guide/dashboard.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
plans/mockups/1051/**
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-6: preserves — the overlap is only the letters "ai" in the folder name `venue-detail`; no AI call is added or changed.

## Reuse Check

- DenseGridDirective (src/app/core/directives/dense-grid.directive.ts) — rung: 4 — why: a card must span rows by its own measured height, no directive does that, and two pages need it — uses: .c-page, .c-rows, .c-rows-card, .c-icon-btn

## Adopt Check

- none — why: the project's own classes

## Defaults

- one-breakpoint-set — applies — how: `$break-desktop-min` and `$break-large-min` from the shared breakpoint names
- empty-state-on-list — applies — how: every venue card keeps its present empty text
- loading-and-error-states — exception — why: no data request is added or changed
- unit-dropdown-add — exception — why: no unit dropdown is added or changed
- live-summary — exception — why: the total keeps its calculation; only its place changes
- house-scroll — exception — why: no scrolling block is added
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted; every existing confirm stays
- app-list-container — exception — why: neither page is an entity list
- disabled-explains-why — applies — how: the WhatsApp button keeps appDisabledWhy with its present reason
- row-action-icons — exception — why: no row gets or changes an edit or remove action
- tooltip-tap-dismiss — applies — how: the shared appTooltip on the two icon buttons
- deleted-product-keeps-recipe-row — exception — why: no product or recipe is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want to see all supplier orders of a weekend on one screen so that I do not scroll past empty space.

## Functional Requirements

### Must Have (P0)
- [ ] From 1024 px the columns design; below it a dense grid (cards at least 18rem wide); one column on a phone, in the order of today.
- [ ] Every action, link, test id, tour mark and disabled reason stays.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — existing pages; only places and widths change.
- Hebrew RTL; logical properties only.

## Mockups
- unit-grid — page: production unit — change — file: plans/mockups/1051/unit-grid.html — covers: src/app/pages/production-units/** — does: the two small buttons of a card send by WhatsApp and copy, as the text buttons do today, with their names in a tooltip; the tabs work as today; rows are not clickable
- venue-grid — page: venue — change — file: plans/mockups/1051/venue-grid.html — covers: src/app/pages/venues/components/venue-detail/** — does: every button and link does what it does today; rows are not clickable
- small-changes — page: supplier orders field and the line above the dashboard numbers — change — file: plans/mockups/1051/small-changes.html — covers: src/app/pages/inventory/components/reorder/**, src/app/pages/dashboard/components/business-performance/** — does: clicking "קבעתם" brings the suggested quantity back, as today; the report link and period buttons work as today

Mockups-approved: Human 2026-12-31 — 15824e494e93f2f9

## Atomic Sub-tasks

- [x] D1: Remove the redundant title above the dashboard numbers — drop `h2.perf__title` and its style; the section keeps its `aria-label`; the line is drawn only when there are numbers — business-performance files in scope
- [x] D2: Move "קבעתם" out of the quantity field, after the unit — the field keeps one width and normal padding, typed or not — reorder files in scope
- [x] D3: Name only the events under a product, without amounts — `split_` returns each event name once, in the purchase and preparation tabs — production-units files in scope
- [x] D4: Lay the supplier cards out in columns from 1024 px (page width --page-max-content, 2 columns, 3 from large) and in a dense grid below it, through DenseGridDirective; the total moves to the tab line; quantity reads number first, then unit; the stock mark sits beside the product name — production-units files and core directives in scope
- [x] D5: Lay the venue cards out in two columns from 1024 px (contacts, hours and equipment beside menus, videos and notes) and in the same dense grid below it, the videos card two columns wide; a one-line heading card on top; infrastructure and extra equipment share one card — venue-detail files in scope
- [x] D6: Prove both pages at seven widths and update the two guide pages — e2e and docs files in scope

## Technical Considerations
- New files needed: the e2e spec.
- Model, backend, auth, security, data: none.

## Out of Scope
- Equipment that shows a raw id (`eq_001`) in the demo data.

## Critical Questions
- none

## Execution Notes
- D3 is written in the slot wt-1 (branch fix/1051-rows-card-remarks); its spec file passes 19 of 19.
- The Human (2026-12-31): the dense grid only below 1020 px, above it the columns design as first drawn. Built on the shared 1024 px breakpoint.
- decision: behaviour: on a phone the rows inside a card keep the shared boxed look (plan 1047); the mockup drew them as a table. Reverse: a local layout for the rows on these two pages.
- decision: behaviour: the event chips stay on their own line under the title. Reverse: give the page header a slot beside the title.
- decision: behaviour: on a tablet the videos card takes the whole line. Reverse: span 2 in `venue-detail.component.scss`.
- approved: docs/app-guide/dashboard.md (Human, 2026-12-31) - the guide row no longer names the removed title.
- `.worktree-plan` was written by hand: take-plan needs the plan on main, and this branch grows from the run branch.
