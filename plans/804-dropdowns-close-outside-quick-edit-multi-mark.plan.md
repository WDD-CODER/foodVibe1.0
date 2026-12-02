# Plan 804 — Dropdowns close on an outside click, and the quick edit prices every marked supplier

Status: draft
Depends-on: 787
Snapshot: 2ee6a58a

## Problem Statement

Dandan, 2026-12-02, validating plan 787 on wt-2 (`orch/cleanup-w1` @ 0ee5974b):

1. **Dropdowns do not close on a click outside.** Seen on the supplier search in the quick edit
   (`app-chip-search-dropdown` inside `app-modal-shell`); Dandan: "basically every dropdown in the app should always close
   on click outside". The shared pickers each carry their own outside-click handling (`custom-select`,
   `custom-multi-select`, `search-combobox`, `chip-search-dropdown`, `supplier-picker` templates), and at least one of
   them fails inside a popup.
2. **Adding a supplier does not mark it, and only one chip can be marked.** Plan 787 made the marked chip single
   (`focusId_`, `quick-edit-product-panel.component.ts:93,174-176`). Dandan: the quick edit is where a price is entered
   either for one supplier or for all the suppliers that sell at that price — marking several chips and changing the
   price must set that price on every marked supplier. A supplier picked from the search is marked at once. A marked
   chip is shown active (the app's green/teal selected chip state).
3. **The supplier search input is wider than its content**; its width should follow what is typed (with a sensible
   minimum for the placeholder).

## Goals & Success Criteria

Goal: every dropdown closes when the user clicks outside it, everywhere; the quick edit prices all marked suppliers at
once and marks a newly added supplier; the search input fits its content.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new spec cases: each of the five pickers
  closes its list on a pointer-down outside it, also when rendered inside `app-modal-shell`; the quick-edit panel
  marks a supplier picked from the search; with two chips marked, saving a typed price writes it to both suppliers and
  leaves unmarked suppliers' prices unchanged; no chip marked still writes the general price (787 rule).
- [ui] `e2e/ui/804-1.spec.ts`: recipe builder → open an ingredient's quick-edit popup → open the supplier search
  list → click the popup's title → the list is closed.
- [ui] `e2e/ui/804-2.spec.ts`: product form `/inventory/add` → open the base-unit list → click the page header →
  the list is closed.
- [human] Quick edit (popup and inline in a recipe row): add a supplier from the search · its chip turns active
  (green/teal); mark a second chip, change the price, save · both suppliers show the new price on the product page,
  the others keep theirs; the search field is as wide as its text.
- [human] Open any dropdown in the app (product form, recipe builder, stock count, a popup) and click outside it · it
  closes every time.

## Execution Mode
- Parallel: no — runs into `orch/cleanup-w1` after 787.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/custom-select/**
src/app/shared/custom-multi-select/**
src/app/shared/search-combobox/**
src/app/shared/chip-search-dropdown/**
src/app/shared/supplier-picker/**
src/app/shared/scrollable-dropdown/**
src/app/shared/client-picker/**
src/app/core/directives/**
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
public/assets/data/dictionary.json
e2e/ui/804-1.spec.ts
e2e/ui/804-2.spec.ts
docs/workflow-kit/manifest.json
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

- INV-1: preserves — prices are saved through the existing product save path; only which suppliers get the price changes.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Outside click: one shared mechanism the pickers
  already use (the click-outside directive under `src/app/core/directives/` or the scrollable dropdown) — family
  `pickers`, rung 1; fix it once there and make every picker use it. Active chip: the existing selected chip state —
  family `chips`, rung 1.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- dropdown-opens-down — exception — why: where a list opens is unchanged (plan 781); this plan only adds closing on an outside click
- unsaved-changes-on-leave — applies — how: marking chips and a typed price count in the panel's `hasChanges()`
- house-keyboard-focus — exception — why: keyboard handling is unchanged (Escape still closes a list and returns focus to its field); only a pointer click outside is added
- confirm-destructive-action — exception — why: nothing is deleted; unmarking a chip is undone by marking it again before saving
- house-tooltip — exception — why: no hint is added; differing prices show as the price field's placeholder
- hints-in-tooltips — exception — why: no explanation is added; the placeholder names the state
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- anchored-popup — exception — why: no small floating box is added
- row-action-icons — exception — why: no row action changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want any open list to close when I click elsewhere.
- As a chef, I want to set one price for several suppliers at once in the quick edit.

## Functional Requirements

### Must Have (P0)
- [ ] Every shared picker closes its open list on a pointer-down outside the field and its list, in pages and inside
  popups (`app-modal-shell`, top-layer popovers); a click inside the list or field never closes it early.
- [ ] Quick edit: any number of supplier chips can be marked; marked chips use the active (green/teal) chip state.
- [ ] A supplier picked from the search is added and marked at once.
- [ ] Saving with marked chips writes the typed price to every marked supplier; unmarked suppliers keep their prices;
  no chip marked writes the general price (787).
- [ ] With several marked chips whose prices differ, the price box starts empty with the placeholder «מחירים שונים» (no silent pick of one); with equal prices it shows that price.
- [ ] The supplier search input's width follows its content (minimum: the placeholder), never wider than the panel.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Active chip = the existing selected chip look (green/teal), the same in popup and inline.
- New dictionary key only for the «מחירים שונים» placeholder.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make every dropdown close on a click outside it, also inside popups — one shared mechanism for all pickers; specs; 804-1, 804-2 — src/app/shared/custom-select/**, src/app/shared/custom-multi-select/**, src/app/shared/search-combobox/**, src/app/shared/chip-search-dropdown/**, src/app/shared/supplier-picker/**, src/app/shared/scrollable-dropdown/**, src/app/shared/client-picker/**, src/app/core/directives/**, e2e/ui/804-1.spec.ts, e2e/ui/804-2.spec.ts
- [x] A2: Let the quick edit mark several suppliers and save the price to all of them — multi-mark, active chip look, added supplier marked; spec — src/app/shared/quick-edit-product-panel/**
- [x] A3: Make the supplier search field as wide as its text — src/app/shared/quick-edit-product-panel/**, src/app/shared/chip-search-dropdown/**

## Technical Considerations
- A1: find why the outside click is missed inside `app-modal-shell` (event stopped, listener on `document` vs the
  top layer, or the list rendered outside the field's host) and fix it in the shared place; do not add a second
  listener per picker.
- A2: `focusId_` becomes a set of marked ids; keep the 785 NG0950 guard and `hasChanges`.
- New files needed: `e2e/ui/804-1.spec.ts`, `e2e/ui/804-2.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- Average price across suppliers (Dandan's "extra" idea, 2026-12-02) — its own plan after his answers.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the 787 cards (card ②/④–⑤ remarks).
- decision: behaviour: several marked chips with different prices → empty price box with the placeholder «מחירים שונים», so
  one price is never silently picked. Reverse: show the first marked supplier's price.
- review (Architect + PM, Planner 2026-12-02): one shared outside-click fix instead of five; quick-edit change follows
  787's panel; no invariant touched. open: none.
- A1 root cause: `app-modal-shell` stops click propagation on its panel, so the directive's `document:click` never fired. `ClickOutSideDirective` (the one shared mechanism all five pickers use) now listens for `pointerdown` on `document` in the capture phase. `search-combobox` and `client-picker` `closeOnOutsideClick` now default to true.
- evidence: pnpm run build -> exit 0; pnpm run lint -> 0 errors; pnpm run test:ci -> exit 0, 3460 of 3460 SUCCESS; kit-manifest-check, kit-checks, override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check -> exit 0.
- [ui] 804-1 / 804-2: written, not run.
