# Plan 826 — Every list shows the centred loader inside its own body while its rows load

Status: draft
Depends-on: 825
Snapshot: c896de40

## Problem Statement

Default `loader-centered` (on, Dandan 2026-12-03): a list or panel that is loading shows the loader in the middle of
its own area. Plan 825's check found (2026-12-03, slot wt-1) that on `/inventory` the list body is EMPTY while the
products read is in flight: `inventory-product-list.component.html:135-150` renders only the error/empty `@if` and the
`ready` rows; `loading` renders nothing, and the only loader is the page-level one in `app-content`. A retry after a
failed read also lands on an empty body. The same holds for the other lists built on `app-list-shell`'s
`shell-table-body` (grep 2026-12-03): client list, equipment list, invoices list, menu library list, supplier list,
trash, front-desk knowledge, stock count, restaurant menu and dish sales; only the recipe book has its own `.rb-wait`
loader (plan 819).

Spec `e2e/ui/825-1.spec.ts` already holds the check as `test.fixme('… — app gap, plan 826 …')` (commit 0b351ba6 on
`orch/style-w2`); this plan turns it into a passing test.

## Goals & Success Criteria

Goal: while a list's rows load, its body shows the shared loader in the middle — never an empty box.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass.
- [ui] `e2e/ui/825-1.spec.ts`: the two `loader is centred` tests are `test`, not `test.fixme`, and pass — `/inventory`
  at 375 and 1366 px with the products read held 3 s → `.table-body > app-loader` is visible and its centre is within
  8 px of the body centre.
- [ui] `e2e/ui/826-1.spec.ts`: `/suppliers` and `/inventory/equipment` with their list read held 3 s → the same.
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line

## Execution Mode
- Parallel: no — runs in run `style-w2` after 825.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/list-shell/**
src/app/shared/loader/**
src/app/pages/inventory/components/inventory-product-list/**
src/app/pages/inventory/components/invoices-list/**
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/equipment/components/equipment-list/**
src/app/pages/clients/components/client-list/**
src/app/pages/menu-library/components/menu-library-list/**
src/app/pages/suppliers/components/supplier-list/**
src/app/pages/trash/**
src/app/pages/frontdesk/knowledge/**
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/dish-sales/**
e2e/ui/825-1.spec.ts
e2e/ui/826-1.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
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
- INV-6: preserves — the front-desk knowledge list only gains a loader; no AI call changes.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Prefer one input on `app-list-shell` (e.g.
  `loading`) that renders the shared `app-loader` centred in the table body, so each list only passes its load state
  (family `list-container`, rung 1; family `loader`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loader-centered — applies — how: app-list-shell shows the shared app-loader centred in its body while the list loads
- loading-and-error-states — applies — how: loading now shows in the list body; error with retry unchanged
- empty-state-on-list — applies — how: the empty state still shows when the loaded list is empty
- app-list-container — applies — how: the list frame is unchanged
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- house-keyboard-focus — exception — why: focus unchanged
- hints-in-tooltips — exception — why: no explanation text
- one-breakpoint-set — exception — why: no new `@media` rule
- house-column-carousel — exception — why: the columns are unchanged
- house-scroll — exception — why: no scroller added
- row-action-icons — exception — why: row icons unchanged

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a user, I want to see that a list is loading, right where its rows will appear.

## Functional Requirements

### Must Have (P0)
- [ ] `app-list-shell` shows the shared `app-loader` centred in its table body while its list is loading (one input).
- [ ] Every list in scope passes its load state, so the body is never empty while loading (incl. after «נסה שוב»).
- [ ] 825-1's loader tests are un-fixme'd and pass; 826-1 covers suppliers and equipment.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- The loader is the shared cooking-pot loader, default variant (no own box, plan 819).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the shared list frame show the centred loader while its rows load — src/app/shared/list-shell/**
- [x] A2: Pass the loading state from every list so its body is never empty while loading — 825-1, 826-1 — the list folders above, e2e/ui/825-1.spec.ts, e2e/ui/826-1.spec.ts

## Technical Considerations
- Run the UI specs on a slot seeded with `pnpm run seed:qa` (plan 823); mock exact read URLs (825-1 uses
  `/\/api\/v1\/data\/products(\?.*)?$/`).
- New files needed: `e2e/ui/826-1.spec.ts`.

## Out of Scope
- The page-level loader in `app-content` (plan 820 already keeps the header).

## Critical Questions
- none

## Execution Notes
- origin: plan 825's check (2026-12-03) — the inventory list body is empty while loading; Planner chose "add the
  body loader" (default `loader-centered`, Dandan 2026-12-03).
- review (Architect + PM, Planner 2026-12-03): one input on the shared list frame, every list passes its state. open: none.
- build/lint/test:ci/test:scripts -> exit 0; list-shell gets loading input (app-loader in table body); 7 lists pass loadState()===loading; stock-count, dish-sales, restaurant-menu, trash keep their own loader.
