# Plan 1052 — Every number field selects its whole number on the first click

Status: draft
Track: code
Depends-on: 1051
Caused-by: unknown
Snapshot: b7677d44

## Problem Statement

The Human checked plan 1051 on 2027-01-01, accepted its cards and remarked:

- In many number fields a click does not select the number, so typing 1 into a field that shows 0 gives 10. Today a field selects its number only when its component imports `SelectOnFocusDirective`; 44 fields in the app do not get it.
- `/inventory/reorder`: the mark "קבעתם" should read "שונה".

The same message asks for a better page header, a better back button and a clear "covered" block on `/inventory/reorder`. Those change the look and get their own plan with mockups.

## Goals & Success Criteria

**Primary:** the first click, tap or Tab into any number field selects the whole number.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/number-select.service.spec.ts --include=src/app/core/directives/select-on-focus.directive.spec.ts --include=src/app/appRoot/app.component.spec.ts` passes.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `/inventory/reorder` and `/inventory/waste` · click a number field and type 1 · the field shows 1 (`e2e/ui/1052-1.spec.ts`).
- [human] any page with a number field that shows a number · click it once and type 1 · the field shows 1.
- [human] `/inventory/reorder` · type a number in "להזמין" · the mark after the unit reads "שונה".

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/number-select.service.ts
src/app/core/services/number-select.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/appRoot/app.component.ts
public/assets/data/dictionary.json
e2e/ui/1052-1.spec.ts
docs/app-guide/reorder.md
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-none: preserves — a browser listener and one word; no data, server or auth path changes.

## Reuse Check

- NumberSelectService (src/app/core/services/number-select.service.ts) — family: number-box — rung: 4 — why: the directive works only where a component imports it, which is how 44 fields were missed; one listener for the whole app cannot be forgotten

## Adopt Check

- NumberSelectService (src/app/core/services/number-select.service.ts) — verdict: skip — why: about thirty lines on browser events, no library needed

## Defaults

- loading-and-error-states — exception — why: no data request is added or changed
- one-breakpoint-set — exception — why: no style changes
- disabled-explains-why — exception — why: no button is added or changed
- tooltip-tap-dismiss — exception — why: no tooltip is added or changed
- dropdown-opens-down — exception — why: no dropdown is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a chef, I want a click on a number to select it so that what I type replaces it.

## Functional Requirements

### Must Have (P0)
- [ ] The first click, tap or Tab into any editable number field selects the whole number; a second click places the cursor as usual.
- [ ] Read-only and disabled numbers, and ordinary text fields, behave as today.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no screen: a listener and one dictionary word; no component is added.

## Mockups
- none — one word changes ("קבעתם" becomes "שונה"); nothing else looks different

## Atomic Sub-tasks

- [x] D1: Select the whole number on the first click into every number field in the app — one listener started by the app, as KeyboardInsetService is — number-select service and its spec, app.component.ts, breadcrumbs.md, component-families.md, e2e 1052-1
- [x] D2: Change the mark on a changed order quantity to the word the Human chose — dictionary.json, docs/app-guide/reorder.md

## Technical Considerations
- New files needed: the service, its spec and one e2e spec.
- Model, backend, auth, security, data: none.

## Out of Scope
- The page header, the back button and the "covered" block: their own plan, with mockups.
- Removing `SelectOnFocusDirective` from the components that have it: it does no harm beside the listener.

## Critical Questions
- none

## Execution Notes
- The run `rows-shared` is not on main yet; this plan is built on a branch that grows from `orch/rows-shared`.
