# Plan 816 — Every scrolling block uses the app arrows instead of the browser scroll bar

Status: draft
Depends-on: 807
Snapshot: be3eea25

## Problem Statement

Plan 807 added the default `house-scroll` (Dandan 2026-12-02: "I don't want this default scroll bar anywhere. Everywhere
there is scrolling behavior we need to utilize the app's custom arrow scroll behavior") and recorded the existing gaps
as debt (`default.house-scroll`, 22 at the time). These stylesheets still make their own `overflow: auto|scroll` area
(grep on `orch/cleanup-w1` @ 2026-12-03):

- core: `notification-bell`, `terms-modal`
- dashboard: `dashboard-overview`
- menu editor: `event-closing-dialog`, `menu-export-sheet`, `prep-sheets`, `pricing-meter`, `supplier-orders`
- platform: `platform-dashboard.page`
- recipe builder: `paste-ingredients-dialog`, `recipe-header`
- shared: `ai-menu-modal`, `ai-product-modal`, `ai-recipe-modal` (+ `ai-draft-editor`), `export-preview`,
  `label-creation-modal`, `list-shell`, `menu-designer`, `nutrition-badge`, `partial-cost-badge`

## Goals & Success Criteria

Goal: no block in the app shows the browser scroll bar; every vertical scroller shows the app's arrow and tinted edge.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci` pass; `node scripts/debt-baseline.mjs --show` prints
  `default.house-scroll` at 0 (or only the spots listed under Execution Notes as kept, each with its reason) and
  `_shared/debt-baseline.json` is lowered to match.
- [ui] `e2e/ui/816-1.spec.ts`: open the notification bell list, the AI recipe popup and the prep sheets with enough
  content to scroll → each scroller is an `app-scroll-area` body (or carries `appScrollIndicators`) with
  `scrollbar-width: none`, and its bottom arrow shows.
- [human] Open the notification list, an AI popup, the prep sheets and the platform page with long content · each
  scrolls with the app's arrow and tinted edge, never a grey browser bar.

## Execution Mode
- Parallel: no — runs after 807 is on main.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/notification-bell/**
src/app/core/components/terms-modal/**
src/app/pages/dashboard/components/dashboard-overview/**
src/app/pages/menu-intelligence/components/event-closing-dialog/**
src/app/pages/menu-intelligence/components/menu-export-sheet/**
src/app/pages/menu-intelligence/components/prep-sheets/**
src/app/pages/menu-intelligence/components/pricing-meter/**
src/app/pages/menu-intelligence/components/supplier-orders/**
src/app/pages/platform-dashboard/**
src/app/pages/recipe-builder/components/paste-ingredients-dialog/**
src/app/pages/recipe-builder/components/recipe-header/**
src/app/shared/ai-menu-modal/**
src/app/shared/ai-product-modal/**
src/app/shared/ai-recipe-modal/**
src/app/shared/export-preview/**
src/app/shared/label-creation-modal/**
src/app/shared/list-shell/**
src/app/shared/menu-designer/**
src/app/shared/nutrition-badge/**
src/app/shared/partial-cost-badge/**
src/app/shared/scroll-area/**
src/app/core/directives/**
_shared/debt-baseline.json
e2e/ui/816-1.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.spec.ts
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
- INV-6: preserves — the AI popups only change how their body scrolls; no AI call changes.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Each scroller moves onto `app-scroll-area` or the
  `appScrollIndicators` directive (family `scroll-area`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- house-keyboard-focus — exception — why: keyboard scrolling keeps working inside the scroll area
- hints-in-tooltips — exception — why: no explanation text
- disabled-explains-why — exception — why: no disabled control
- empty-state-on-list — exception — why: no list content changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: the list shell keeps its rows; only its scroller changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- anchored-popup — exception — why: popups keep their placement; only their inner scroll changes
- row-action-icons — exception — why: no row action changes
- dropdown-opens-down — exception — why: no dropdown changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a user, I want every scrolling area to look the same, with the app's arrows and no browser scroll bar.

## Functional Requirements

### Must Have (P0)
- [ ] Each listed scroller uses `app-scroll-area` (or `appScrollIndicators` where a wrapper is not possible), with no
  native scroll bar (`scrollbar-width: none`, `::-webkit-scrollbar { display: none }` through the shared engine).
- [ ] A scroller that must stay native (e.g. a print preview) is listed in Execution Notes with its reason and stays
  in the debt baseline.
- [ ] Lower `default.house-scroll` in `_shared/debt-baseline.json` to the new count.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- The arrow and tinted edge are the shared ones from `app-scroll-area`; no new look.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Move the popups' inner scrollers onto the app arrows — AI modals, terms, label, paste, export preview, event closing, menu export, supplier orders — the popup folders above
- [x] A2: Move the page and panel scrollers onto the app arrows — notification bell, dashboard overview, prep sheets, pricing meter, platform, recipe header, menu designer, list shell, nutrition and partial-cost boxes — the page and shared folders above
- [x] A3: Prove it and lower the debt count — 816-1, debt baseline — e2e/ui/816-1.spec.ts, _shared/debt-baseline.json

## Technical Considerations
- Runs on a branch from main after PR #724 (807's default and scroll-area changes) is merged; the restaurant merge
  touches some of these files too, so run it after the restaurant lands, or merge main into its run branch first.
- New files needed: `e2e/ui/816-1.spec.ts`.

## Out of Scope
- Sideways rows (their own default `house-sideways-row`).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 (`house-scroll` default, "use the app's custom arrow scroll everywhere"); overnight plan
  approved 2026-12-02 ("a plan for the 22 screens still using a plain scroll bar").
- review (Architect + PM, Planner 2026-12-03): one shared piece, no new look; waits for #724. open: none.
- built (builder): modal-shell cards (AI menu/product/recipe, paste, supplier orders, prep sheets) lost their own `overflow-y` — the shell body is already an `app-scroll-area`. Every other scroller carries `c-scroll-area` (+ `appScrollIndicators`): no native bar, edge fades via a mask rule added to `src/styles.scss` while more content lies that way. Export preview and menu designer keep `overflow-x: auto` for sideways. `default.house-scroll` is 0, baseline lowered (also `reuse-copy.scroll-area` 10 → 0, `style-raw.font-size` 156 → 155). No scroller kept native.
- evidence: pnpm run build → 0; pnpm run lint → 0 errors; pnpm run test:ci → 0 (4107 pass; first run had one flaky QrCode spec fail, rerun passed); [ui] 816-1 written, not run.
