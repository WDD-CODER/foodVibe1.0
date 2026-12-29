# Plan 1030 — Staff can save their recipe after the owner chose a supplier on a line

Status: done
Track: fix
Depends-on: none
Caused-by: 917
Snapshot: d80d20110930065c1dafa47ea3df49c703d77c9e

## Problem Statement
A staff member may edit a recipe or dish they created. When the owner has chosen a supplier on one of its lines, the staff member can no longer save that recipe, whatever they change: the server answers 403 and the page says "אין לך הרשאה לפעולה הזו".

Why: staff receive no `price` (plan 917, ADR 0038). `hasPricedSupplier` (`src/app/pages/recipe-builder/services/recipe-form.service.ts`) keeps a line's supplier only when `price > 0`, so the form sends the line without it. A line's supplier is a money field on write (plan 536), so the server reads the missing supplier as a money change and refuses the whole save. The stored recipe is not harmed.

Checked on 2026-12-28 by running the real functions of `server/utils/permissions.js` on a sample recipe with one chosen supplier (not clicked in the app):

| Staff saves | Today |
|---|---|
| any edit from the form (supplier missing) | refused |
| the same with the supplier kept | saved |
| the line with the supplier deleted | refused |
| another product put on that line | refused |

The last two are refused even when the form sends everything right.

Same cause, second effect: the recipe export of a staff member reads the form, so a line with a chosen supplier is listed under the automatic supplier.

## Goals & Success Criteria
**Primary:** a staff member can save every ordinary edit of a recipe they created, and the owner's supplier choice stays on every line that still holds the same product.

- [auto] `server/test/staff-reads-no-money.test.js` "a staff save of a recipe without the line's supplier keeps the owner's choice": a `recipes` and a `dishes` document created by staff, one line with `supplierId`; a staff PUT that changes the name and sends that line without `supplierId` → 200, and the stored line still has the supplier.
- [auto] same file "staff delete or replace a line that has a supplier": a staff PUT without that line → 200 and the line is gone; a staff PUT with another `referenceId` on the same line `_id` → 200 and the stored line has no supplier.
- [auto] same file "staff still cannot choose a supplier": a staff PUT that changes a line's `supplierId`, or adds one to a line (an existing, replaced or new line) → 403 and the stored document is unchanged.
- [auto] same file "the owner clears a supplier": an owner PUT that sends the line without `supplierId` → 200 and the stored line has none.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/services/recipe-form.service.spec.ts` passes. New cases: with sources that have no `price` key the chosen supplier is kept; a visible price of 0 and a supplier that is gone from the product are still left off.
- [auto] `pnpm run test:server` → exit 0 (on a plan branch it runs only the server test files the change needs).
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/recipe-builder/<a recipe demo-staff created, with a supplier the owner chose on one line>` signed in as demo-staff · change an amount and save · the recipe is saved and "אין לך הרשאה לפעולה הזו" does not appear.
- [human] The same recipe signed in as demo-owner · open the truck button on that line · the supplier the owner chose is still marked.

## Execution Mode
- Parallel: yes
- Concurrent plans: none now. 1020 lists `src/app/pages/recipe-builder/**` and `server/test/**`; it is not started, and it picks this change up from main.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/utils/permissions.js
server/test/permissions.test.js
server/test/staff-reads-no-money.test.js
src/app/pages/recipe-builder/services/recipe-form.service.ts
src/app/pages/recipe-builder/services/recipe-form.service.spec.ts
docs/brain/gotchas.md
server/test/event-payments.test.js
server/test/restaurant-registry.test.js
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/pages/recipe-builder/services/recipe-ai-flow.service.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — staff still cannot set, change or clear the supplier of a line that stays, and still change only what they created; no new amount is sent to them. A supplier goes only together with the ingredient it belonged to.

## Reuse Check
- none — two existing functions of `permissions.js` and one of the recipe form are extended; the hidden-price test is the existing `isPriceHidden`

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — exception — why: no new data request; the page keeps its loader and its errors
- empty-state-on-list — exception — why: no list is added
- app-list-container — exception — why: no list is added
- one-breakpoint-set — exception — why: no media query is added
- row-action-icons — exception — why: no row action is added
- unsaved-changes-on-leave — exception — why: the form keeps its question as today
- live-summary — exception — why: no total changes
- unit-dropdown-add — exception — why: no dropdown is added
- confirm-destructive-action — exception — why: no delete is added; removing a row in the form keeps its undo notice
- deleted-product-keeps-recipe-row — exception — why: the row of a deleted product is drawn and saved as today

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol and print one line per commit: `ok` or `conflict: <what>`. All `ok` → continue.
STOP for a go only on a `conflict`.

## User Stories
- As a cook, I want to fix an amount in my own recipe, so that I do not need the owner for every correction.
- As an owner, I want my supplier choice to stay when a cook edits the recipe, so that costs and orders stay right.

## Functional Requirements

### Must Have (P0)
- [x] A staff save of their own recipe or dish is not refused because of a supplier the owner chose.
- [x] The owner's choice stays on a line that keeps its product.
- [x] Staff cannot set, change or clear a supplier.

### Should Have (P1)
- [x] A staff member's recipe export lists a line under the supplier the owner chose.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: nothing on a page changes, only what is saved.
- No new dictionary keys.

## Atomic Sub-tasks

- [x] A1: Put the owner's supplier back when staff save a line without it — in `restoreHiddenMoney` for `recipes` and `dishes`: an incoming line that matches a stored line by `_id`, has the same `referenceId`, and has no `supplierId` gets the stored `supplierId`. A line whose `referenceId` changed gets nothing. It also covers a supplier that has since left the product — server/utils/permissions.js, server/test/staff-reads-no-money.test.js
- [x] A2: Let staff delete or replace an ingredient that had a supplier — in `moneyFieldsChanged` for `recipes` and `dishes`: a stored line's `supplierId` is left out of the "before" side when the "after" has no line with that `_id`, or that line has another `referenceId`. The "after" side is compared whole, so a supplier staff send themselves is still a change. The existing case "setting, changing and clearing a recipe line supplier is a money change" stays as it is and passes — server/utils/permissions.js, server/test/permissions.test.js, server/test/staff-reads-no-money.test.js
- [x] A3: Keep the chosen supplier in the recipe form when prices are hidden — `hasPricedSupplier` also accepts a source where `isPriceHidden(source)` (`src/app/core/engine/supplier-choice.ts`); this also puts the export right — src/app/pages/recipe-builder/services/recipe-form.service.ts, src/app/pages/recipe-builder/services/recipe-form.service.spec.ts
- [x] A4: Write down that a dropped money field makes the server refuse the whole save — add it to the entry "A `price > 0` check skips every supplier for staff" — docs/brain/gotchas.md

## Technical Considerations
- Dependencies: plans 536 (line supplier), 917 (money hidden from staff), 1028 (`isPriceHidden`); all on main.
- New files needed: none.
- Model changes: none.
- Backend / API: same routes; some staff saves that got 403 now get 200.
- Auth and validation: the money check stays; only a supplier that leaves together with its ingredient no longer counts. The assistant's own money checks (`server/services/operator-*.js`) use the same function and follow the same rule.
- Security surface: a staff member could already delete a line without a supplier; the test "staff still cannot choose a supplier" guards the rest.
- Data / migration: none; no stored recipe was harmed.
- Project checks: model option — a fixed rule in code; no AI.

## Out of Scope
- Showing staff which supplier the owner chose: the picker lists prices and stays hidden from them.
- Changing a preparation into a dish (or back) as staff: it creates a new document, and a staff-made document is stored without suppliers (plan 536).

## Critical Questions
- Q: May staff delete, or replace the product of, an ingredient whose supplier the owner chose, in a recipe they created? A: approved by the Human 2026-12-28: yes; the supplier goes away with the ingredient.

## Execution Notes
- origin: seen while closing 1028, 2026-12-28; the Human: "plan 1030".
- The number is 1030 by hand: `next-plan-number.mjs` answers 1000 (reported to the kit on 2026-12-27).
- Planner 2026-12-28, for the builder: `test:server`, `test:ci`, the build and the lint are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- Planner 2026-12-28: the first note (in 1028) said a staff save may drop the supplier. The check showed the server refuses the save instead.
- builder: `vitest run test/staff-reads-no-money.test.js` -> exit 0, 24 passed; `test/permissions.test.js` -> 41 passed; the five other server files of FOCUSED_TESTS -> 118 passed.
- builder: `ng test --include=.../recipe-form.service.spec.ts` -> 18 of 18 SUCCESS.
- builder: `ng test` on recipe-ingredients-table.component.spec.ts + recipe-ai-flow.service.spec.ts -> 72 of 72 SUCCESS.
- builder: `pnpm run build` -> exit 0.
- Closed 2026-12-29: the Human answered both cards with done; merged to main in #826.
