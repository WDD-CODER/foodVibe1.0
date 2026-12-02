# Plan 815 — The supplier popup opens above its button without its tooltip, and menu orders use real supplier prices only

Status: draft
Depends-on: 811
Snapshot: bc98bc6e

## Problem Statement

Dandan, 2026-12-02, validating 811 on wt-2 (`orch/cleanup-w1` @ 115587ec). Cards ②③④ done; open:

1. **① Placement and tooltip.** The recipe row's supplier popup (`app-supplier-picker`) should open **above** its
   button when there is room, and below only when there is not (today it prefers below). While the list is open the
   button's tooltip must not show; the tooltip shows only on hover while the list is closed.
2. **⑤ Menu orders never use the average.** In «הזמנות לספקים» (event supplier orders) a product is always ordered at
   a real supplier's price: remove the «ממוצע (אוטומטי)» option from that panel's picker and drop the average choice
   that 805/811 added there (811 D100/D101). The panel lists only the real suppliers with their prices; a line with no
   pick uses the cheapest supplier (orders keep cheapest, plan 805). The average stays only for costing (recipes,
   quick edit, recipe cost, event planned cost outside the orders panel).

## Goals & Success Criteria

Goal: the supplier popup sits above its button with no tooltip on top of it, and orders show only real prices.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with spec cases: the supplier picker's
  placement prefers above (`placeInViewport` `prefer: 'above'`), falls back below when there is no room above; the
  button tooltip is suppressed while the list is open; the supplier-orders picker has no auto/average row; an event
  line priced by the average before this plan (stored `fromSupplierId: 'average'`) now orders at the cheapest
  supplier's price.
- [ui] `e2e/ui/815-1.spec.ts`: recipe builder, a row in the middle of the window → press its supplier button → the
  list's bottom is within 12 px above the button's top, and no tooltip element is visible.
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the supplier button, closed (tooltip) and open (no tooltip)
- [human] Event menu → «הזמנות לספקים» → a product's supplier icon · only real suppliers with their prices are listed,
  no «ממוצע».

## Execution Mode
- Parallel: no — runs into `orch/cleanup-w1` after 811.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/supplier-picker/**
src/app/shared/tooltip/**
src/app/pages/menu-intelligence/components/supplier-orders/**
src/app/core/engine/event-plan.engine.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/models/menu-event.model.ts
public/assets/data/dictionary.json
e2e/ui/815-1.spec.ts
e2e/ui/810-2.spec.ts
e2e/ui/811-1.spec.ts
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

- INV-1: preserves — event supplier moves still save through the event save path; only the average option is removed.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Placement: `placeInViewport` with `prefer: 'above'`
  (family `tooltip`, rung 1). Picker: the existing supplier picker with an input to hide the auto row (family
  `pickers`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- anchored-popup — applies — how: the supplier list placed above its button by `placeInViewport`, below when no room
- house-tooltip — applies — how: the button's tooltip is the shared tooltip, hidden while the list is open
- dropdown-opens-down — exception — why: the supplier picker is a small floating box (anchored-popup), not a field dropdown
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- house-keyboard-focus — exception — why: keyboard handling unchanged
- hints-in-tooltips — exception — why: no new explanation text
- disabled-explains-why — exception — why: no new disabled control
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- row-action-icons — exception — why: no row action changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want the supplier list right above the button, with nothing covering it.
- As a planner, I want menu orders priced at real supplier prices only.

## Functional Requirements

### Must Have (P0)
- [ ] Supplier picker: `placeInViewport(... prefer: 'above')`; below only when above does not fit.
- [ ] The picker button's tooltip does not show while its list is open (and hides when the list opens).
- [ ] Supplier-orders panel: the picker shows only real suppliers (no auto/average row); remove the average choice
  handling there and in `event-plan.engine.ts` for orders; a stored average entry from 811 reads as "no pick"
  (cheapest supplier).
- [ ] Update 810-2 / 811-1 where the placement or the auto row changes their assertions.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- none

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Open the supplier popup above its button and hide its tooltip while the list is open — 815-1 — src/app/shared/supplier-picker/**, src/app/shared/tooltip/**, e2e/ui/815-1.spec.ts
- [x] A2: Price menu orders at real supplier prices only, with no average option — src/app/pages/menu-intelligence/components/supplier-orders/**, src/app/core/engine/event-plan.engine.ts

## Technical Considerations
- New files needed: `e2e/ui/815-1.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- Which supplier orders go to by kind of goods (plan 806).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the 811 cards (① above + no tooltip while open; ⑤ orders use real prices only),
  then `approved, merge cleanup-w1 after 813 passes` (this plan; 813 was the planned number, taken by another session).
- decision (Human 2026-12-02): reverses 811 D100/D101 and the orders part of 805's event choice.
- review (Architect + PM, Planner 2026-12-02): costing keeps the average; ordering is real prices only. open: none.
- evidence: build, lint, test:ci (3494 pass), kit-manifest-check, kit-checks, override/ledger/breadcrumbs/ci-scope, lint:icons, lint:no-native-select → exit 0.
- behaviour: a stored average entry from 811 reads as no pick and orders at the cheapest supplier's price; lines with no entry keep average costing — reverse: ignore the entry in event-plan.engine.ts.
- [ui] 815-1: written, not run.
