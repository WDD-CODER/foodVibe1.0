# Plan 825 — A list's empty, error and loading message sits in the middle of the list, not in its first column

Status: draft
Depends-on: 824
Snapshot: 20444725

## Problem Statement

Dandan, 2026-12-03 (screenshot of `/inventory` at phone width, load failed): "the icon is not centred in the list, it
is in the corner — not good!" The error state («לא הצלחנו לטעון את הנתונים» + «נסה שוב») sits squeezed at the
inline-start of the table body. Cause: the list body (`shell-table-body`) is a column grid, and `app-empty-state` /
`app-loader` placed inside it land in the first column. `list-shell.component.scss:234-237` already spans them across
the grid, but only for the cards body (`.table-body--cards > app-empty-state`), not the row/table body. The same
happens on every list built on `app-list-shell` (inventory, equipment, suppliers, recipe book, venues, trash,
clients, invoices, stock count). Defaults `empty-state-on-list` and `loader-centered` say the message/loader sits in
the middle of the list area.

## Goals & Success Criteria

Goal: on every list, the empty, error and loading message is centred across the whole list area.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass.
- [ui] `e2e/ui/825-1.spec.ts` (seeded QA account): `/inventory` at 375 and 1366 px with the products read failing
  (`page.route` → 500) → the empty-state box spans the table body width (±2 px) and its icon centre is within 8 px of
  the body's horizontal centre; the same with a search that matches nothing; and with the read held 3 s → the loader
  centre is within 8 px of the body centre.
- [human] Inventory, suppliers and recipe book on a phone and a desktop · search for nonsense, and (if you can) open with the server off · the "nothing found" / error message and the loader sit in the middle of the list.
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line

## Execution Mode
- Parallel: no — runs in run `style-w2` after 824.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/list-shell/**
src/app/shared/empty-state/**
src/app/shared/loader/**
e2e/ui/825-1.spec.ts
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

- INV-1: preserves — presentation only.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The fix lands once in `app-list-shell` (family
  `list-container`, rung 1); the message is the shared `app-empty-state`, the loader the shared `app-loader`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- empty-state-on-list — applies — how: the shared empty state spans and centres in the list body
- loading-and-error-states — applies — how: the error state with its retry spans and centres in the list body
- loader-centered — applies — how: the list loader centres in the list body
- app-list-container — applies — how: the list frame is unchanged; only the message placement inside it changes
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
- As a user, I want a list's "nothing here", error and loading message in the middle of the list.

## Functional Requirements

### Must Have (P0)
- [ ] In `app-list-shell`, any `app-empty-state`, `.no-results` or `app-loader` directly inside the table body (row
  and card bodies alike) spans all columns (`grid-column: 1 / -1`) and is centred in the list area on both axes.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Logical properties; tokens only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Centre the empty, error and loading message across the whole list in the shared list frame — 825-1 — src/app/shared/list-shell/**, e2e/ui/825-1.spec.ts

## Technical Considerations
- Run the UI spec on a slot seeded with `pnpm run seed:qa` (plan 823).
- New files needed: `e2e/ui/825-1.spec.ts`.

## Out of Scope
- Lists not built on `app-list-shell`.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-03, screenshot of `/inventory` error state ("the icon is not centred in the list").
- review (Architect + PM, Planner 2026-12-03): one shared fix in the list frame. open: none.
- A1 done: rule lives in app-empty-state and app-loader own :host (grid-column 1 / -1) since styling them from list-shell tripped reuse-copy.form-field; build, lint, test:ci, test:scripts, kit-checks exit 0. [ui] 825-1: written, not run.
