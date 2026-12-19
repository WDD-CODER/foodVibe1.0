# Plan 964 — In the event dish search, the business's own dishes carry a "שלי" mark

Status: draft
Track: fix
Depends-on: none
Caused-by: 933
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (card ⑧)

## Problem Statement

Plan 933 puts the business's own dishes first in the event page's "add dish" search. The Human's card ⑧ passed the
search itself but could not tell which result is the business's own dish: the catering business `rdct_yael` has
"מוס שוקולד אלינאה" and "מוס שוקולד לבן והל עם עוגת עננים נוגט ופיסטוק" and the starter library holds copies with the
same names, so two rows read the same. The result list shows only the name (`app-search-combobox` with
`labelOf`, no option template in `menu-dish-row.component.html`).

An own item is one with no `_masterId` (`isOwnItem` in `src/app/core/utils/own-first.util.ts`, plan 933); a starter copy
the chef edited keeps its `_masterId`.

## Goals & Success Criteria

Goal: a chef who types a dish name in the event page's "add dish" box can tell, in the list, which row is the
business's own dish and which one comes from the starter library, because the own rows carry a small "שלי" mark.
The Human's words (card ⑧): "tester can't tell which result is the business's own dish. Needs a visible marker or a
named demo dish." Source: [cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts` passes. New cases: with the own recipe "מוס שוקולד אלינאה" (no `_masterId`) and a starter recipe with the same name "מוס שוקולד אלינאה" (`_masterId: 'm1'`), typing `מוס שוקולד` shows 2 rows; the first row (own) contains one element `[data-testid="dish-own-mark"]` reading "שלי" and the second row has none; a list of only starter recipes shows no mark; a starter copy the chef edited (it keeps `_masterId`) shows no mark.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/menu-intelligence` (open any event of the catering business `rdct_yael`) · "+ הוסף קורס", "+ הוסף מנה", type `מוס שוקולד` · the rows that are the business's own dishes ("מוס שוקולד אלינאה", "מוס שוקולד לבן והל עם עוגת עננים נוגט ופיסטוק") show a small "שלי" chip after the name, the starter rows of the same name show no chip, and the own rows are still first.

Re-checked by: the Human's card ⑧ (re-sent after the run).

## Execution Mode
- Parallel: yes — touches only the dish row component of the event page; plans 965–968 do not share its files.
- Concurrent plans: 965, 966, 967, 968.
- Isolated DB: no
- No stored-data change: the mark is drawn from `_masterId`, which already exists on every document.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.scss
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one presentational component of the event page; no server route, schema, permission or tenancy rule is touched. The mark only reads `_masterId`, which the page already receives.

## Reuse Check

- none — no new component, util, pipe or `.c-*` class: the mark is the existing `c-chip c-chip--tag c-chip--sm` inside the existing `#optionTemplate` slot of `app-search-combobox` (the way `ingredient-search.component.html` draws its type chip), and the own/starter rule is the existing `isOwnItem` of plan 933. uses: .c-chip, .c-chip--tag, .c-chip--sm, .c-chip--teal

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want to see which dish in the search list is my own so that I do not add the starter copy with the same name by mistake.

## Functional Requirements

### Must Have (P0)
- [ ] In the event page's "add dish" list, a row whose recipe has no `_masterId` shows a "שלי" chip after the name; a row with a `_masterId` shows nothing extra.
- [ ] The order (own first, plan 933), the cap of 12 rows, the keyboard picking and the click picking do not change.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; one chip is added inside an existing dropdown row on `/menu-intelligence/:id`.
- New key in `public/assets/data/dictionary.json` (append): `own_item_mark`: "שלי".
- The chip sits after the name, on the logical end side, so it reads correctly in RTL; no physical `left`/`right`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add a "שלי" chip to the business's own dishes in the event page's dish search — pass an `#optionTemplate` to `app-search-combobox` that prints the name and, when the recipe has no `_masterId` (`isOwnItem` from `@utils/own-first.util`), a `c-chip c-chip--tag c-chip--sm c-chip--teal` chip with `data-testid="dish-own-mark"` and the text of the new key; expose `isOwn_ = (r: Recipe) => isOwnItem(r)` on the component; keep `labelOf`/`keyOf` for filtering — `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html`, `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.ts`, `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.scss` (name and chip on one line with a gap, logical properties)
- [x] A2: Add the dictionary key — append `own_item_mark` = "שלי" — `public/assets/data/dictionary.json`
- [x] A3: Cover it with spec cases — own plus same-name starter (mark on the first row only), starters only (no mark), edited starter copy (`_masterId` kept, no mark); the pick still emits the right recipe — `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts`

## Technical Considerations
- Dependencies: `SearchComboboxComponent` (`optionTemplate` content child), `isOwnItem` (plan 933).
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query item present; dictionary key named; no folder gets a new file, so no `breadcrumbs.md` line.

## Out of Scope
- The same mark in other pickers (the recipe builder's ingredient search, the stock-count matching list, the import) — only the event dish search was asked for.
- Changing the order or the 12-row cap.
- Renaming or de-duplicating starter copies.
- A named demo dish (the Human offered it as an alternative to the mark; the mark covers every dish).

## Critical Questions
- Q: Mark the own rows or the starter rows? A: decided by Planner (recommended): the own rows get "שלי" — it is what the Human asked for, and the starter rows stay as they are.
- Q: Should a starter copy the chef edited count as own? A: decided by Planner (recommended): no — it keeps its `_masterId`, as in plan 933; only items the business made itself are marked.

## Execution Notes
- behaviour: the mark is a teal tag chip reading "שלי" after the dish name, on every own row, not only when a starter row with the same name exists (one rule, no per-list comparison).
- behaviour: the mark applies to the event page's dish search only; other pickers are listed in Out of Scope.
- size: 4 files plus the dictionary hotspot.
- cause note: Caused-by 933 because the plan that ordered the list put own dishes first but left the two kinds looking the same.
- evidence: `pnpm exec ng test ... --include=.../menu-dish-row.component.spec.ts` -> exit 0, TOTAL: 23 SUCCESS.
- evidence: the other FOCUSED_TESTS (22 Angular specs, one call with --include each) -> exit 0, TOTAL: 333 SUCCESS; 10 server tests -> 319 passed; 2 script tests -> 13 pass. The 3 e2e files need a running app: not run.
- behaviour: the chip sits at the far (logical end) side of the dropdown row, using the list row's own layout, as the ingredient search draws its type chip; no new class, so menu-dish-row.component.scss is unchanged. Reverse: wrap name and chip in one element.
