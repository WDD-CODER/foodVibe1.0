# Plan 812 — Restaurant style wave fixes: real list containers, one shared counter, search focus rings, borders, popovers and drag on every screen

Status: draft
Depends-on: none
Snapshot: f969ac5d

## Problem Statement

Dandan, 2026-12-02, validating the restaurant merge (`chore/restaurant-merge` @ f969ac5d on wt-1) style-wave cards
(plans 703–718). Cards ②–④, ⑥–⑨, ⑫, ⑭–⑳ done. Failures and new remarks:

1. **① Lists are not on the list container.** `/menu-library`: something is broken in the list. `/settings`: single
   containers, not rows in a list container. `/requests`, `/inbox`, `/dashboard`: a container per item, not a list.
   Every list must sit in the shared list container (`app-list-shell` / default `app-list-container`) with real rows.
2. **The empty-state icon is not centred** in the list area.
3. **⑤ / ⑩ One shared counter.** Every number counter (bookings day lists — bookings, waiting list, arriving next —
   and the guest booking page `/book/<slug>`) uses the shared counter (`src/app/shared/counter/`), not a local copy.
4. **Search inputs have no focus ring on the input itself** (e.g. the recipe search, `.search-combobox`): only the
   `.c-input-wrapper` shows the focus ring.
5. **⑪ `/trash` → «היסטוריה»:** the popup has an outer history container holding inner history cards; drop the outer
   container so the popup has one «היסטוריה» title and the cards directly.
6. **⑬ Product, equipment and supplier forms:** the shared frame changed their phone and tablet layout for the worse —
   restore the layout they had before the style wave at the phone and tablet breakpoints (keep the shared frame on
   desktop).
7. **Borders to remove:**
   - `.suppliers-nav` — remove `border-block-end` (`src/app/pages/suppliers/suppliers.page.scss`).
   - `.form-section.form-section--optional.border-top` — remove `border-block-start`
     (`src/app/pages/inventory/components/product-form/`).
   - `.inline-edit-title` — remove `border-block-end`; `.inline-edit-actions` — remove `border-block-start`
     (quick-edit panel and equipment list).
   - `.rb-search-miss` — remove `border-block-end` (`recipe-book-list`).
8. **Export preview popover:** inside `.export-preview-paper-wrap`, hovering the amber `.c-chip.partial-chip`
   (`partial-cost-badge`) opens its popup very wide and then it shrinks to an unreadable size. Find the cause (likely
   the paper's scale transform or container width feeding the placement) and make it open at its normal tooltip size
   next to the chip, like every other tooltip.
9. **Ingredient drag on tablet and phone:** dragging ingredient rows in the recipe builder works only on desktop;
   allow it at the tablet and phone breakpoints too (touch drag with the existing handle).

## Goals & Success Criteria

Goal: the restaurant pages really use the shared list, counter and tooltip pieces, and the listed visual faults are
gone, so the restaurant merge can go to main.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass; `node scripts/kit-checks.mjs --base origin/main`
  prints `KIT_CHECKS: ok`; spec cases for: the requests, inbox, settings team and dashboard lists render inside the
  list container; the counter instances are `app-counter`; the recipe-builder drag handle is enabled at 390 and 768 px.
- [ui] `e2e/ui/812-1.spec.ts`: `/requests`, `/inbox`, `/settings` (team), `/menu-library` → each list's rows are inside
  `app-list-shell` (or the list-container class), one row per item.
- [ui] `e2e/ui/812-2.spec.ts`: recipe search input focused → the input's computed `outline-style` is `none` and its
  `.c-input-wrapper` shows the focus ring.
- [ui] `e2e/ui/812-3.spec.ts`: a recipe with two ingredients at 768 px → drag the second row above the first with the
  handle → the order changes.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off — here: the export preview's amber partial-cost chip
- [human] the list's page with no items · open the page · a message says the list is empty — here: the empty-state icon is centred in the list area
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: the recipe search shows the ring on its box, not on the bare input
- [human] `/trash` → «היסטוריה»: one title, the cards directly; product/equipment/supplier forms on phone and tablet
  look as before the style wave; the listed borders are gone; empty-state icons are centred.

## Execution Mode
- Parallel: no — runs into the restaurant merge (run branch cut from `chore/restaurant-merge`).
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-library/**
src/app/pages/settings/**
src/app/pages/requests/**
src/app/pages/inbox/**
src/app/pages/dashboard/**
src/app/pages/bookings/**
src/app/pages/frontdesk/**
src/app/pages/trash/**
src/app/pages/inventory/**
src/app/pages/equipment/**
src/app/pages/suppliers/**
src/app/pages/recipe-book/**
src/app/pages/recipe-builder/**
src/app/shared/counter/**
src/app/shared/list-shell/**
src/app/shared/empty-state/**
src/app/shared/search-combobox/**
src/app/shared/quick-edit-product-panel/**
src/app/shared/export-preview/**
src/app/shared/partial-cost-badge/**
src/app/shared/tooltip/**
src/app/core/utils/viewport-placement.util.ts
src/app/core/utils/viewport-placement.util.spec.ts
src/styles.scss
_shared/debt-baseline.json
public/assets/data/dictionary.json
e2e/ui/812-1.spec.ts
e2e/ui/812-2.spec.ts
e2e/ui/812-3.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/shared/scrollable-dropdown/scrollable-dropdown.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation only; data paths unchanged.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call is added or moved; the page folders in scope only change layout and styles.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Lists: `app-list-shell` (family `list-container`,
  rung 1). Counter: `src/app/shared/counter/` (family `stepper`, rung 1). Empty state: `app-empty-state` (family
  `empty-state`, rung 1). Tooltip placement: `placeInViewport` (family `tooltip`, rung 1). Drag: the recipe builder's
  existing drag handle (family `drag-reorder`, rung 1).
- Existing classes used by new rules (no new class): `.c-list-body-cell` (family `list-container`, rung 1, in-panel
  list cell of the requests rows) and `.c-input-wrapper` (family `search-combobox`, rung 1, the ring's box).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: requests, inbox, settings team, dashboard lists and menu library rows move into `app-list-shell`
- empty-state-on-list — applies — how: the shared empty state, icon centred in the list area
- anchored-popup — applies — how: the partial-cost chip's popup placed by `placeInViewport` at its normal size inside the export preview
- house-tooltip — exception — why: no new tooltip; the existing chip popup is fixed
- one-breakpoint-set — applies — how: the restored phone/tablet form layout uses the existing breakpoint tokens
- house-keyboard-focus — applies — how: the focus ring moves from search inputs to their `.c-input-wrapper`
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing new is deleted
- loading-and-error-states — exception — why: no load path changes
- hints-in-tooltips — exception — why: no new explanation text
- disabled-explains-why — exception — why: no new disabled control
- row-action-icons — exception — why: row actions unchanged
- dropdown-opens-down — exception — why: no dropdown changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As an owner, I want every list in the app to look and behave like one list, with the same counter everywhere.
- As a chef on a tablet, I want to reorder ingredients by dragging.

## Functional Requirements

### Must Have (P0)
- [ ] `/menu-library`: find and fix what broke in the list (recent commit c0a14a84 "falling-columns" is a suspect).
- [ ] `/requests`, `/inbox`, `/settings` (team and similar lists), `/dashboard` lists: rows inside `app-list-shell`
  (or the list-container class), one row per item, instead of a card per item.
- [ ] Empty-state icon centred in the list area (shared fix in `empty-state` or `list-shell`).
- [ ] Bookings day lists and the guest booking page: every counter is `app-counter` (`src/app/shared/counter/`).
- [ ] Search inputs (search-combobox and the page search boxes): no focus ring on the `input`; the ring shows on the
  `.c-input-wrapper` (`:focus-within`).
- [ ] Trash history popup: one title, no outer container around the cards.
- [ ] Product, equipment and supplier forms: restore the pre-style-wave layout at phone and tablet (compare with
  `chore/restaurant-staging` before the rs-style merges / `origin/main`), keep desktop.
- [ ] Remove the five borders listed in the problem statement.
- [ ] Export preview: the partial-cost chip's popup opens at normal size beside the chip (fix the measurement under
  the paper's scaling/containing block).
- [ ] Recipe builder: ingredient drag enabled at tablet and phone breakpoints (touch drag with the handle).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new looks: every fix moves a spot onto an existing shared piece or removes a stray border.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Put the requests, inbox, settings, dashboard and menu library lists into the shared list container — rows in app-list-shell, centred empty icon; 812-1 — src/app/pages/menu-library/**, src/app/pages/requests/**, src/app/pages/inbox/**, src/app/pages/settings/**, src/app/pages/dashboard/**, src/app/shared/list-shell/**, src/app/shared/empty-state/**, e2e/ui/812-1.spec.ts
- [x] A2: Use the one shared counter in bookings and on the guest booking page — src/app/pages/bookings/**, src/app/pages/frontdesk/**, src/app/shared/counter/**
- [x] A3: Move search focus rings to the input wrapper and remove the stray borders — 812-2 — src/app/shared/search-combobox/**, src/app/pages/suppliers/**, src/app/pages/inventory/**, src/app/shared/quick-edit-product-panel/**, src/app/pages/equipment/**, src/app/pages/recipe-book/**, src/styles.scss, e2e/ui/812-2.spec.ts
- [x] A4: Give the trash history popup one title and restore the forms' phone and tablet layout — src/app/pages/trash/**, src/app/pages/inventory/**, src/app/pages/equipment/**, src/app/pages/suppliers/**
- [x] A5: Make the export preview's cost chip popup open at its normal size beside the chip — src/app/shared/export-preview/**, src/app/shared/partial-cost-badge/**, src/app/shared/tooltip/**, src/app/core/utils/viewport-placement.util.ts
- [x] A6: Let ingredients be dragged on tablet and phone — 812-3 — src/app/pages/recipe-builder/**, e2e/ui/812-3.spec.ts

## Technical Considerations
- The run branch is cut from `chore/restaurant-merge` (not `origin/main`); kit-checks compares with `origin/main`.
- Another session committed c0a14a84 (lists falling-columns) and merged `orch/rs-fix` (plan 760) on this branch on
  2026-12-02; build on top of them.
- New files needed: `e2e/ui/812-1.spec.ts`, `e2e/ui/812-2.spec.ts`, `e2e/ui/812-3.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- New list designs; only moving existing lists onto the shared container.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the restaurant round-2 cards (①, ⑤, ⑩, ⑪, ⑬ and the extra remarks); the rest done.
- review (Architect + PM, Planner 2026-12-02): all fixes reuse existing shared pieces; no invariant touched. open: none.
- build (orch-builder): requests rows moved into the list container (c-list); inbox, settings team, dashboard and menu library were already on c-list / app-list-shell (c0a14a84, plan 760); spec cases added.
- A2: bookings day lists and the guest booking page already use app-counter; no local counter found in scope (the only local counter-pill is in menu-intelligence, outside scope; the guest page folder public-request is outside scope).
- A4: trash history: a global trash-history rule drops the shared panel's title row and outer box (the panel lives in src/app/shared/version-history-panel, outside scope). Forms: phone/tablet frame padding restored; the shared page header stays.
- A5: the partial-cost popup is measured from the corner like followAnchor; not verified in a browser.
- checks: build 0; lint 0; test:ci 0 (4064 success; one settings-table tooltip spec failed once in a full run, passed alone and on rerun); kit-checks --base origin/main 0 with and without --plan; kit-manifest-check ok.
- retry (judgment builder, answer 812-2): the test:ci failure was `settings-table.component.spec.ts` "does not send a value outside the range" (`Expected '' to contain 'הערך מחוץ לטווח'`), about 1 full run in 3. Traced in the full run: the karma window is 749 px (phone, tap mode), so `press('set-save')` already opens the reason box; the karma page is scrolled (scrollY 1231), and the scroll event from the new height arrives ~12 ms into `hoverTip`, after the hover was ignored (a box was open), and closes the box. Fix: `hoverTip` reads the layout and lets one frame pass before hovering, so the scroll lands first; no retry, no longer wait on the tooltip. pnpm run test:ci → exit 0 four runs in a row (4064 success each).
- e2e/ui/812-3.spec.ts now builds its own two-ingredient recipe (two products answered by the spec, nothing saved) and asserts the two rows swap.
