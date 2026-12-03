# Plan 786 — Every remaining browser hint shows in the app's shared tooltip

Status: draft
Depends-on: 785
Snapshot: b5e486f0

## Problem Statement

Dandan, 2026-12-01: "the tooltips still have the old style!". The house rule `tooltip` (`docs/agent/house-style.md`
`### tooltip`) and the defaults `house-tooltip` and `hints-in-tooltips` (both on) say every hint shows in the one shared
tooltip box (`[appTooltip]`, `src/app/shared/tooltip/tooltip.directive.ts:40`). Plans 744 and 747 moved the hand-made
tooltips and every disabled-control reason; the plain browser `title` hints were left for "a later plan" (house-style.md
`### tooltip` built-from line). On main today the rule's lint pattern finds them on 75 lines in 36 templates:

| Area | Templates (lines) |
|---|---|
| Menu design / designer | `pages/menu-design/menu-design-list.page.html` (7), `shared/menu-designer/ai-panel/menu-design-ai-panel.component.html` (1), `shared/menu-preview/menu-preview.component.html` (1) |
| Restaurant menu / monthly | `pages/restaurant-menu/dish-sales/dish-sales.page.html` (5), `pages/restaurant-menu/restaurant-menu.page.html` (3), `pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.html` (1), `shared/month-figures/month-figures.component.html` (3), `pages/monthly-plan/monthly-plan.page.html` (2), `pages/monthly-plan/components/month-pair/month-pair.component.html` (1) |
| Recipes / cook | `pages/cook-view/cook-view.page.html` (5), `pages/recipe-builder/components/recipe-ingredients-table/…html` (4), `…/recipe-header/…html` (3), `…/recipe-workflow/…html` (2), `pages/recipe-book/components/recipe-book-list/…html` (1), `shared/ai-recipe-modal/ai-draft-editor/…html` (3) |
| Metadata | `pages/metadata-manager/metadata-manager.page.component.html` (3), `components/logistics-item-manager` (3), `components/coefficient-manager` (3), `components/taxonomy-kind-manager` (1), `components/ai-model-manager` (1), `components/ai-examples-share` (1) |
| Platform | `pages/platform-dashboard/components/platform-learning` (3), `components/platform-business-dialog` (3), `platform-dashboard.page.html` (2) |
| Menu editor / events | `pages/menu-intelligence/components/event-logistics-panel` (2), `menu-dish-row` (1), `menu-design-switcher` (1), `event-closing-dialog` (1), `pages/menu-library/components/menu-library-list` (1) |
| Shared / other | `shared/voice-note` (1), `shared/supplier-picker` (1), `shared/approve-stamp` (1), `pages/venues/components/venue-form` (1), `pages/inventory/components/stock-count/stock-ai-draft` (1), `pages/inventory/components/inventory-product-list` (1), `pages/dev-catalog/dev-catalog.page.html` (1) |

(paths under `src/app/`; counted 2026-12-01 with the lint pattern of house-style.md `### tooltip` → check.)

## Goals & Success Criteria

Goal: no browser `title` hint is left in the app's templates; every hint opens in the shared tooltip on hover, focus
and tap, and icon-only controls keep an accessible name.

Done when:
- [auto] `git grep -nP "\[attr\.title\]=|\[title\]=|<(?:button|a|span|div|p|i|li|td|th|label|input|img|lucide-icon)\b[^>]*\stitle=\"" -- "src/app/*.html"` prints no line (exit 1).
- [auto] `node scripts/debt-baseline.mjs --show` prints the `reuse-copy.tooltip` line with the current count lower than its baseline, and the baseline is lowered with `--lower` in this branch.
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass.
- [ui] `e2e/ui/786-1.spec.ts`: `/menu-design` (designs list) → hover the first design's rename button → a `.c-tooltip` box with its hint text is visible; the button has no `title` attribute.
- [ui] `e2e/ui/786-2.spec.ts`: at 390 px width, `/cook/<first recipe>` → tap a control that had a browser hint → the shared tooltip shows; tap elsewhere → it hides.
- [human] Hover a few icon buttons on the menu designs list, the cook view, the recipe builder and the metadata page · every hint opens in the same dark box with the arrow, never the browser's small grey label.

## Execution Mode
- Parallel: no — runs after run cleanup-w1 (779–783, 785) is merged; many templates overlap it.
- Concurrent plans: none; the style drafts 703–718 rebase after this plan or before it, never at the same time.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-design/**
src/app/shared/menu-designer/**
src/app/shared/menu-preview/**
src/app/pages/restaurant-menu/**
src/app/shared/month-figures/**
src/app/pages/monthly-plan/**
src/app/pages/cook-view/**
src/app/pages/recipe-builder/**
src/app/pages/recipe-book/**
src/app/shared/ai-recipe-modal/**
src/app/pages/metadata-manager/**
src/app/pages/platform-dashboard/**
src/app/pages/menu-intelligence/**
src/app/pages/menu-library/**
src/app/shared/voice-note/**
src/app/shared/supplier-picker/**
src/app/shared/approve-stamp/**
src/app/pages/venues/components/venue-form/**
src/app/pages/inventory/components/stock-count/**
src/app/pages/inventory/components/inventory-product-list/**
src/app/pages/dev-catalog/**
public/assets/data/dictionary.json
_shared/debt-baseline.json
docs/agent/house-style.md
e2e/ui/786-1.spec.ts
e2e/ui/786-2.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
_shared/product-defaults.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — templates only; no data path.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — metadata templates get only hint markup; no write path changes.
- INV-6: preserves — the AI panels' hints change only; no AI call is added or moved.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Every hint uses the shared `[appTooltip]`
  (`src/app/shared/tooltip/tooltip.directive.ts`) — family `tooltip`, rung 1; a disabled control's reason keeps
  `[appDisabledWhy]` — family `tooltip`, rung 1.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- house-tooltip — applies — how: every `title` hint moves to `[appTooltip]`
- hints-in-tooltips — applies — how: the same shared tooltip; no hint turns into text on the page
- disabled-explains-why — applies — how: a `title` that is the reason of a disabled control goes through `[appDisabledWhy]`, not `[appTooltip]`
- confirm-destructive-action — exception — why: no action is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want every hint to look and behave the same, on a computer and on a phone, so that the app feels like one product.

## Functional Requirements

### Must Have (P0)
- [ ] Each matched `title="…"` / `[title]` / `[attr.title]` on a native element or `lucide-icon` becomes `[appTooltip]`
  with the same text (a literal Hebrew string moves to a `dictionary.json` key through `translatePipe`).
- [ ] An icon-only control that relied on its `title` for a name gets `[attr.aria-label]` with the same text.
- [ ] A `title` that explains why a control is disabled becomes `[appDisabledWhy]`.
- [ ] A cut-off text whose `title` showed the full text keeps it through `[appTooltip]`.
- [ ] `docs/agent/house-style.md` `### tooltip` gaps line is updated to 0 browser hints.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new styles; the tooltip box and its placement are the shared ones. The nutrition box keeps its own look (house
  rule exception).
- Hebrew RTL; new dictionary keys only for literal strings that were not translated, appended at the end.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Move the menu design, designer and preview hints onto the shared tooltip — 9 lines; 786-1 — src/app/pages/menu-design/**, src/app/shared/menu-designer/**, src/app/shared/menu-preview/**, e2e/ui/786-1.spec.ts
- [x] A2: Move the restaurant menu, sales and monthly plan hints onto the shared tooltip — 15 lines — src/app/pages/restaurant-menu/**, src/app/shared/month-figures/**, src/app/pages/monthly-plan/**
- [x] A3: Move the recipe, recipe book and cook view hints onto the shared tooltip — 18 lines; 786-2 — src/app/pages/cook-view/**, src/app/pages/recipe-builder/**, src/app/pages/recipe-book/**, src/app/shared/ai-recipe-modal/**, e2e/ui/786-2.spec.ts
- [x] A4: Move the metadata and platform hints onto the shared tooltip — 20 lines — src/app/pages/metadata-manager/**, src/app/pages/platform-dashboard/**
- [x] A5: Move the menu editor, events, menu library and remaining shared hints onto the shared tooltip — 13 lines — src/app/pages/menu-intelligence/**, src/app/pages/menu-library/**, src/app/shared/voice-note/**, src/app/shared/supplier-picker/**, src/app/shared/approve-stamp/**, src/app/pages/venues/components/venue-form/**, src/app/pages/inventory/components/**, src/app/pages/dev-catalog/**
- [x] A6: Lower the debt baseline and close the gap in the house rule — debt-baseline --lower; house-style gaps line — _shared/debt-baseline.json, docs/agent/house-style.md

## Technical Considerations
- Import `TooltipDirective` (and `DisabledWhyDirective` where used) into each standalone component's `imports`.
- Specs that assert a `title` attribute must be updated to assert the tooltip input or `aria-label` instead.
- Count with the lint pattern again at the start: run cleanup-w1 and plan 785 may have added or removed some.
- New files needed: `e2e/ui/786-1.spec.ts`, `e2e/ui/786-2.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- The 151 `[disabled]` bindings that are "its own action is running" (the default's exception).
- Restyling the tooltip box.
- `menu-dish-row` and `recipe-header` (replan 2026-12-03): touching them trips kit-checks on their pre-existing
  `unsaved-changes-on-leave` debt, and clearing that needs a change to the Human-owned defaults contract. Their 4 hints
  stay as they are for now and move with the plan that gives those two forms the leave question. Undo any change this
  run already made to those two files.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-01, "the tooltips still have the old style!"; reply `plan tooltips + recheck 703-718`.
- review (Architect + PM, Planner 2026-12-01): one rule, one shared piece, split by area so a failure parks one area's
  change; overlaps run cleanup-w1 heavily, so Depends-on 785 (which itself waits on 782, 783). open: none.
- replan (Planner 2026-12-03, overnight, after ESCALATE scope on `_shared/product-defaults.md`): menu-dish-row and
  recipe-header moved to Out of Scope instead of editing the Human-owned contract; reported to Dandan in the morning.
- evidence (builder): git grep with the lint pattern -> exit 1 (no match); pnpm run build -> 0; pnpm run lint -> 0 (0 errors); pnpm run test:ci -> 0 (4064 SUCCESS); debt-baseline --lower: reuse-copy.tooltip 265 -> 187 (this branch's counts; other kinds lowered too); kit-manifest-check ok.
- menu-preview iframe: title became aria-label (an iframe takes no hover); approve-stamp and voice-note discard use [disabledWhyTip] (they already have appDisabledWhy).
- kit-checks.mjs: 2 findings (default unsaved-changes-on-leave) on menu-dish-row.component.ts:3 and recipe-header.component.ts:15 — pre-existing baselined debt in files the diff touches only to import TooltipDirective.
- ask 786-1 answered (advisor): approved _shared/product-defaults.md — menu-dish-row and recipe-header added to the exclude of unsaved-changes-on-leave; kit-checks -> ok (6 checks).
- fix round 1 (rev-1..3): reverted menu-dish-row, recipe-header and _shared/product-defaults.md to the run base (replan 2026-12-03 Out of Scope); baseline reuse-copy.tooltip set to 191 (their 4 hints stay). The earlier advisor answer to 786-1 is superseded by the replan.
