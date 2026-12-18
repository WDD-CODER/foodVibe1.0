# Plan 957 — Run branch tests green again: staff dish names and the supplier list staff test

Status: draft
Track: fix
Depends-on: none
Caused-by: 917
Snapshot: 4db136b8
Source: run readiness-fixes-4 (2026-12-18): plan 921 parked on a server test that fails on the run branch itself; the batch-end check failed twice on one client test

## Problem Statement

Two tests on `orch/readiness-fixes-4` fail without any plan's fault, and they stop every later plan:

1. `server/test/dish-analysis-store.test.js:88` ("staff … reads base fields only") still expects a staff read of
   `menuDishes` to hide `name`. Plan 917 (staff never receive money) moved the staff rule to money fields only, and
   plan 919 opens the restaurant menu to staff as a list of dish names and courses with no money. So a staff read now
   carries `name`, and the test fails (`expected { …(9) } to not have property "name"`). Plan 921 tripped on it, and
   its reviewer called a test that drops `name` "weakened". The rule is: staff read the dish name, never money.
2. `src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts:204/213` (plan 918, "staff: the
   add, edit and delete buttons are locked …") fails in some full-suite runs with
   `TypeError: Cannot read properties of null (reading 'injector')` in `lockOf`: one of the three selectors
   (`button.c-btn-primary`, `[aria-label="edit"]`, `[aria-label="delete"]`) finds no element. It passed 5608/5608 on
   one run of the same tip and failed on the next two (the bisect blamed 918, then 937), so it depends on order or
   timing.

## Goals & Success Criteria

Goal: the run branch's own tests pass, so the remaining readiness plans are judged on their own changes.

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/dish-analysis-store.test.js`) passes. The staff case asserts that `name` IS present and that `priceWithVat`, `typedCost`, `rows`, `month`, `nameKey`, `portionFactor` and every other money field of `shared/schemas/money-fields.ts` for that type are absent.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts` passes 5 times in a row (run it 5 times; every run passes).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/test/dish-analysis-store.test.js
src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts
src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts
src/app/pages/suppliers/components/supplier-list/supplier-list.component.html
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — two test files (and, only if the cause is in the component, the supplier list itself); no rule changes. The staff rule of INV-1 as approved for plan 917 (money fields only) is what the server test is brought in line with.

## Reuse Check

- none — test fixes only; uses: none (no new class or token; the list keeps its current markup)

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change the list frame
- one-breakpoint-set — exception — why: no style change
- row-action-icons — exception — why: the row's pencil and trash buttons stay as they are; only the test that finds them is fixed
- disabled-explains-why — exception — why: the locked buttons keep their appDisabledWhy as plan 918 built them; only the test is fixed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on staff, I want the restaurant menu to show me the dish names, without any price or cost.

## Functional Requirements

### Must Have (P0)
- [x] The dish-analysis server test expects staff to read `name` and no money field.
- [x] The supplier-list staff test finds its three buttons in every run, whatever ran before it.

## UI/UX Notes
- Page recipe: none — no screen change.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Bring the staff dish test in line with the money-only rule, so staff see dish names but no money — expect name present, money fields absent — server/test/dish-analysis-store.test.js
- [x] A2: Find why the supplier-list staff test sometimes finds no button, and fix the cause — run it alone and in the full suite; look at state the spec's module-level user signal or another spec leaves behind, and at the list rendering its rows before the query; prefer fixing the spec (reset state, wait for the rows) and change the component only when it really renders late — src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts

## Technical Considerations
- Backend / API: none. Auth and validation: none. Security surface: none. Data / migration: none.
- The full client suite runs once at the run's final gate; this plan's own check runs the one spec 5 times.

## Out of Scope
- Any other flaky test. Plan 921's own VAT findings (it reruns after this plan).

## Critical Questions
- Q: Should staff read the dish name of a restaurant dish? A: (Human, 2026-12-17, approve arch change INV-1 for plan 917, and plan 919's decision that staff see the restaurant menu's names and courses with no money) yes; only money is hidden.

## Execution Notes
- behaviour: written by the Planner during run readiness-fixes-4 at 04:45 on 2026-12-18, so the remaining plans stop failing on these two tests.
- A1: staff read `name` only for menuDishes (STAFF_READ_FIELDS); months and aliases stay hidden, so the test still expects no `name` there. `pnpm --dir server exec vitest run test/dish-analysis-store.test.js` -> exit 0, 25 passed (the one server file of this change; the builder shell hook refuses a bare `pnpm run test:server`).
- A2: cause: the search test leaves `q=zzzz` in sessionStorage `list-state:suppliers`; a later list restores it and renders no rows. Reproduced by seeding that key: 1 FAILED, 8 SUCCESS, `TypeError: Cannot read properties of null (reading 'injector')`. Fix: the spec removes the key before and after each on-screen test; component unchanged.
- The spec run 5 times -> exit 0 each, TOTAL: 9 SUCCESS each. The full client suite was not run (the gate's).
