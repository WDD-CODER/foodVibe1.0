# Plan 715 — Recipe book and recipe builder: empty state, panels, chips, buttons and tokens

Status: draft
Depends-on: 703, 785, 786
Track: code
Snapshot: 7ca87c2a

## Problem Statement
The recipe book is on the shared list page but shows "no match" as a local text box and uses local expander
buttons; the recipe builder — the screen chefs use most — has the most literal values of any page (23 font sizes, 22
weights, ≈120 spacing literals), re-declares the glass surface for its three sections, defines the same "add row"
button and the same warning badge twice, and carries a set of page-local badges and buttons that duplicate
`.c-chip` and `.c-btn-*` (`night/style-audit.md` P5, P8, P9, P11, P13). This plan converges both on the shared empty
state, `.c-glass-panel`, `.c-chip--tag` tones, `.c-btn-ghost(--sm)`, `.c-icon-btn` and tokens. The ingredient and
workflow grids are **not** moved to `.c-list-row`: their rows are `cdkDrag` items, and a `display: contents` row
cannot be dragged.

Verified on `main` (`7ca87c2a`, 2026-12-01); files `origin/orch/cleanup-w1` also changes are marked "after cleanup-w1":
- `recipe-book/components/recipe-book-list/recipe-book-list.component.html:165-178` `.no-results` holds
  `app-empty-state` for an empty book but plain text for no match (`.scss:63-85` restyles the surface); after
  cleanup-w1 the same wrapper also holds the load-failed `app-empty-state` (plan 779); `.labels-btn`
  (`.scss:121`), `.allergen-btn` with `rgba(220,38,38,.2)` (`.scss:173-196`), `.ingredient-clear-btn` (`html:402`,
  `.scss:221`), `.approval-pending-badge` (`html:200`, `.scss:34`, 50% radius, browser `[attr.title]` — plan 786). The
  cost and date tooltips already use the shared `[appTooltip]` (`html:278,302`); no `.cost-tooltip` / `.date-tooltip`
  rule is left.
- `recipe-builder/recipe-builder.page.scss:11-50` `.history-view-banner` + `.btn-back`; `:92-104` `.section-card`
  (`html:235,280,323`); `:143` `.section-toggle-btn`; `:216` `.add-row-btn` (also `recipe-workflow.component.scss:374`);
  `:354` `.logistics-add-btn` (a copy of `.c-btn-primary`). After cleanup-w1 `recipe-builder.page.html/ts/spec` change
  (`onAccordionClickOutside($event)`, `(editProduct)`).
- `recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html:73-110`
  `.incomplete-badge` / `.warning-badge` (defined twice, `.scss:315,348`) / `.unlinked-badge` / `.edit-badge`;
  `.clear-btn` (`.scss:382`), `.qty-btn` (`.scss:111`), `.grid-input` (`.scss:167`); the `.c-icon-btn` restyles are at
  `.scss:41-54,479`. The drag rows already carry the shared `c-drag-*` look. After cleanup-w1 its html/ts/spec change.
- `recipe-builder/components/recipe-workflow/recipe-workflow.component.scss`: `.clear-btn` (`:210`), `.step-badge`
  (`:236`), `.workflow-textarea` (`:248`), `.timer-toggle-btn` (`:273`), `.counter-btn` (`:334`); icons sized by a
  `.wf-icon` class (`html:62,74,77`).
- `recipe-builder/components/recipe-header/recipe-header.component.scss`: rgba at `:78,162,285`, `.recipe-name-input`
  (`:111`), `.yield-sync-badge` / `.add-custom-chip` (`:183,221`), `.type-toggle-btn` (`html:24`, `.scss:146`), `:313`
  physical.
- Kept on purpose (registry `chip`): `logistics-chip`, `scaling-chip`.
- From 703: `.c-glass-panel`, `.c-chip--tag` tones, `app-empty-state`, `styleFindings`.

## Goals & Success Criteria
**Primary:** the recipe book and recipe builder hold no literal value and no page-local copy of a chip, badge,
button or panel the engines already provide; drag-and-drop and steppers keep working.

- [auto] `pnpm run test:scripts` passes, including the new `scripts/test/style-715.test.mjs`: `styleFindings` on every `.html`/`.scss` under `src/app/pages/recipe-book/` and on `src/app/pages/recipe-builder/recipe-builder.page.{html,scss}` and `src/app/pages/recipe-builder/components/{recipe-header,recipe-ingredients-table,recipe-workflow,ingredient-search, preparation-search}/` returns `[]` (every text input and textarea has `c-input`); none contains `section-card`, `add-row-btn`, `warning-badge`, `incomplete-badge`, `unlinked-badge`, `edit-badge`, `step-badge`, `logistics-add-btn`, `no-results` (the recipe book's wrapper is renamed `rb-search-miss`, a layout-only class).
- [auto] `pnpm run test:ci` passes, including new cases in `src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.spec.ts` (a search with no match renders `app-empty-state`) and the existing recipe-builder specs unchanged in behaviour (drag reorder, quantity step, timer toggle).
- [auto] `pnpm run build` passes; `pnpm run lint` exits 0; `pnpm run lint:icons` exits 0; `pnpm run lint:reuse` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] a recipe in the builder on a tablet: the three sections have the same frame as the other app panels; the "missing price" / "not linked" marks look like the app's other small tags; dragging an ingredient row still moves it.
- [human] `/recipe-book`: search for "zzzz" — the same no-result picture as in the menu library appears.
- [human] the list's page with no items · open the page · a message says the list is empty (`/recipe-book` → search "zzzz"; default `empty-state-on-list`)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (`/recipe-book` with the server stopped — still the plan 779 retry block; default `loading-and-error-states`)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (a recipe in the builder → the converted add-row, clear and counter buttons; default `house-keyboard-focus`)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (a recipe in the builder → the ingredient rows' clear and quantity buttons; default `row-action-icons`)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (`/recipe-book` → the cost figure; default `house-tooltip`)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (`/recipe-book` → the cost figure's tooltip; default `hints-in-tooltips`)

## Execution Mode
- Parallel: yes — after 703.
- Concurrent plans: any of 704–717 not in this plan's Depends-on line or depending on it (no two of 704–717 share a file)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/recipe-book/**
src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/pages/recipe-builder/recipe-builder.page.scss
src/app/pages/recipe-builder/components/recipe-header/**
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
src/app/pages/recipe-builder/components/recipe-workflow/**
src/app/pages/recipe-builder/components/ingredient-search/**
src/app/pages/recipe-builder/components/preparation-search/**
scripts/test/style-715.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — templates and styles; recipe save, cost calculation and AI calls are untouched (`*ai*` files under `src/app/**` are not in scope, INV-6).

## Reuse Check

- No-match — family: empty-state — rung: 1 — why: `app-empty-state icon="search"`.
- Section frames — family: engine-classes — rung: 1 — why: `.c-glass-panel`; `.section-toggle-btn` → `.c-icon-btn`.
- Badges (incomplete, warning, unlinked, edit, step, yield-sync, approval pending) — family: chip — rung: 1 — why: `c-chip c-chip--tag c-chip--sm` + tone (amber warning, red incomplete, teal edit/step, glass sync); approval pending as `c-chip--tag c-chip--amber`.
- Buttons (add row ×2, logistics add, clear ×2, labels, allergens, ingredient clear, type toggle, timer toggle, history back) — family: engine-classes — rung: 1 — why: `.c-btn-ghost` / `.c-btn-ghost--sm` / `.c-btn-primary` / `.c-icon-btn`; the labels and allergen expanders → `c-chip c-chip--tap` (`aria-expanded`).
- Grid inputs, workflow textarea, recipe name input — family: form-field — rung: 1 — why: `.c-input` (outline variant `.c-input--outline` where the field sits inside a grid cell).
- Cost and date hints — family: tooltip — rung: 1 — why: already on the shared `[appTooltip]` (`recipe-book-list.component.html:278,302`); nothing to build.
- none new shared.

## Defaults

- empty-state-on-list — applies — how: `app-empty-state` for no match
- app-list-container — exception — why: the ingredient and workflow grids are editable drag-and-drop rows (`cdkDrag`), which cannot be `display: contents` rows; the recipe book list itself is already on `app-list-shell`
- unsaved-changes-on-leave — applies — how: the builder's guard is untouched
- loading-and-error-states — applies — how: the recipe book's load-failed `app-empty-state` with retry (plan 779, after cleanup-w1) stays inside the same `.no-results` / `rb-search-miss` wrapper; only the "no match" text becomes the shared empty state
- hints-in-tooltips — applies — how: the cost and date hints already use `[appTooltip]`; the approval-pending badge's browser `[attr.title]` and every other `title` in `recipe-book/**` and `recipe-builder/**` are converted by plan 786 (covered by 786), so this plan only swaps the badge's look
- house-tooltip — applies — how: the cost and date hints already use the shared `[appTooltip]`; this plan adds no hint and leaves the remaining browser `title` hints to plan 786
- tooltip-tap-dismiss — exception — why: no tooltip is added or moved by this plan
- anchored-popup — exception — why: the labels and allergen expanders only change their button look; their placement is unchanged
- house-column-carousel — exception — why: the recipe book's columns and their fall order are unchanged; only cells' badges and buttons change look
- disabled-explains-why — exception — why: no disabled control is added or changed; disabled-for-a-reason controls are plan 786's
- row-action-icons — applies — how: the ingredient `.clear-btn`, `.qty-btn` and the workflow `.counter-btn` become `.c-icon-btn`; no text button replaces an icon button
- dropdown-opens-down — exception — why: no dropdown is added or changed (the ingredient and preparation search pickers only get tokens)
- house-keyboard-focus — applies — how: the converted buttons use the shared ring; no `outline: none` is added
- one-breakpoint-set — applies — how: `$break-*` names only

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef writing a recipe, I want its warnings and buttons to look like the rest of the app, so that I spot a missing price the same way everywhere.

## Functional Requirements

### Must Have (P0)
- [ ] Recipe book: the no-match text → `app-empty-state icon="search"` with its existing key (the load-failed and
  empty-book branches stay); the `.no-results` surface rules go and the wrapper is renamed `rb-search-miss`; local
  buttons and badges → engines as in the Reuse Check (the approval badge keeps its aria-label; its `title` is plan 786's).
- [ ] Recipe builder page: `.section-card` → `.c-glass-panel` (local `rb-section` keeps padding and gap only);
  `.section-toggle-btn` → `.c-icon-btn`; `.add-row-btn` → `.c-btn-ghost`; `.logistics-add-btn` → `.c-btn-primary`;
  `.history-view-banner` → tokens with `.btn-back` → `.c-btn-ghost--sm`.
- [ ] Ingredients table: badges → chips; `.warning-badge` defined once; `.clear-btn`, `.qty-btn` → `.c-icon-btn`
  (handlers and `appStepHold` unchanged); `.grid-input` → `.c-input.c-input--outline`; the `.c-*` restyle at `:501` goes.
- [ ] Workflow: `.step-badge` → chip; `.workflow-textarea` → `.c-input`; `.timer-toggle-btn` → `c-chip c-chip--toggle`
  (same state); `.counter-btn` → `.c-icon-btn`; icons sized by `[size]` (14 / 16), the `.wf-icon` sizing rule goes;
  the second `.add-row-btn` rule goes.
- [ ] Header: rgba → tokens / `color-mix`; `.recipe-name-input` → `.c-input`; `.yield-sync-badge` → chip;
  `.add-custom-chip` → `c-chip c-chip--tap`; `.type-toggle-btn` → `c-chip c-chip--toggle`; physical → logical.
- [ ] Every literal in the touched stylesheets becomes a token (703 mapping).

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Hebrew RTL. Icons 14 meta, 16 buttons and chips, 18 section heads. No new dictionary key; icons already registered.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Show the recipe book's no-match case as the shared empty state and its buttons and badges as shared ones — src/app/pages/recipe-book/**
- [ ] A2: Draw the builder's sections as shared panels with shared buttons — src/app/pages/recipe-builder/recipe-builder.page.html, .scss
- [ ] A3: Turn the ingredient table's badges, buttons and inputs into shared chips, icon buttons and inputs without touching drag or steppers — src/app/pages/recipe-builder/components/recipe-ingredients-table/**
- [ ] A4: Do the same for the workflow steps and the recipe header — src/app/pages/recipe-builder/components/recipe-workflow/**, src/app/pages/recipe-builder/components/recipe-header/**
- [ ] A5: Move the two search pickers' stylesheets onto tokens — src/app/pages/recipe-builder/components/ingredient-search/**, src/app/pages/recipe-builder/components/preparation-search/**
- [ ] A6: Lock both pages on the shared pieces and tokens — scripts/test/style-715.test.mjs

## Technical Considerations
- The style test `scripts/test/style-715.test.mjs` exports `FILES` (the checked paths) and `ALLOW` (its allow entries, `[]` when none), so plan 718 re-checks the whole run without editing it.
- Dependencies: 703 (shared pieces), 785 (quick-edit panel / partial-cost-badge used by the builder), 786 (title hints in `recipe-book/**`, `recipe-builder/**`); this plan rebuilds on main after `cleanup-w1` merges.
- New files: `scripts/test/style-715.test.mjs`.
- Model changes: none. Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- Project checks: `log-query` item; no dictionary, `app.config.ts` or `src/styles.scss` change.
- Traps: keep `cdkDrag` / `cdkDropList` on the same elements; `.c-icon-btn` must keep `appStepHold`'s pointer handlers
  (the directive sits on the button, the class only changes look).

## Out of Scope
- `paste-ingredients-dialog` (plan 713); swapping steppers for `app-counter`; the scaling chip and logistics chip skins;
  cook view (plan 716).

## Critical Questions
- none

## Execution Notes
- behaviour: ingredient and workflow grids stay grids (drag rows), restyled with tokens and shared badges only.
- behaviour: the quantity and counter buttons keep their hold-to-repeat behaviour; only their look becomes `.c-icon-btn`.
- old build branch origin/feat/715-recipe-book-builder-tokens (2026-11-24) is reference only; rebuild from main.
- recheck 2026-12-01: the recipe book's cost and date tooltips are already the shared `[appTooltip]` (the `.rb-tooltip` merge is dropped); the `.no-results` wrapper now also holds cleanup-w1's load-failed state; the approval badge's `title` is covered by 786; drag rows already carry `c-drag-*`; line numbers re-snapshotted to 7ca87c2a; Depends-on gains 785 and 786.
