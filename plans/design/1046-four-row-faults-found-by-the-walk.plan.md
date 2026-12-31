# Plan 1046 — Fix the four row layout faults the walk found on the new rows screens

Status: draft
Track: design
Depends-on: 1045
Caused-by: 1042
Snapshot: b1420100

## Problem Statement

An agent walk of plans 1042 to 1044 on branch `orch/rows-shared` found four small layout faults:

- `/platform`, AI recipe examples, at 1440: a short text leaves a 140 to 250px gap before its button.
- `/inventory/reorder` at 390: a line with no price shows the label "מחיר" with nothing beside it.
- `/inventory/count`, a finished count, at 390: the total row is indented differently from the other rows.
- `/production-units`, event ticks: at 390 the date and guest count sit at the far left edge and rows with and without a date do not line up; at 1440 a 220 to 280px gap follows a short name.

## Goals & Success Criteria

**Primary:** on these four screens every value sits beside its name, and no label shows without a value.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts --include=src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts --include=src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.spec.ts --include=src/app/pages/production-units/production-units.page.spec.ts` passes, with a new case: a reorder line with no price renders no price label.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [human] `/platform` on a big screen · each example's button sits right after its text.
- [human] `/inventory/reorder` on a phone · a product with no price shows no "מחיר" label.
- [human] `/inventory/count`, a finished count on a phone · the total row starts in line with the rows above it.
- [human] `/production-units` · the date and guest count sit right beside the event name, and every event row starts in the same place, on a phone and on a computer.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.html
src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.scss
src/app/pages/platform-dashboard/components/platform-ai-shots/platform-ai-shots.component.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/production-units/production-units.page.html
src/app/pages/production-units/production-units.page.scss
src/app/pages/production-units/production-units.page.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-6: preserves — only the layout of the AI examples list changes; no AI call, route or key is touched.
- INV-none: preserves — templates and style rules only; no data, service, route or server change.

## Reuse Check

- none — why: the rows piece of plan 1041 is used as it is — uses: .c-rows__value, .c-rows__label

## Adopt Check

- none — why: the project's own classes

## Defaults

- one-breakpoint-set — applies — how: `$break-phone-max` from the shared breakpoint names
- unit-dropdown-add — exception — why: no unit dropdown is added or changed
- live-summary — exception — why: no summary value changes
- house-scroll — exception — why: no scrolling block is added
- ai-knows-now — exception — why: no AI route or prompt is touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a phone user, I want each value beside its name so that I read a row at a glance.

## Functional Requirements

### Must Have (P0)
- [ ] The four faults above are gone at 390 and 1440, with no sideways scroll.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — existing pages keep their layout; only row spacing changes.
- Hebrew RTL; logical properties only.

## Mockups
- none — layout faults against the design already approved in chat for plan 1041; nothing new is designed.

## Atomic Sub-tasks

- [x] B1: Put each AI example's button right after its text — `.ai-shot__body` keeps a fixed 32rem base; let it size to its content up to that width (`flex: 0 1 auto; max-inline-size: 32rem`), and long text still wraps — platform-ai-shots files in scope
- [x] B2: Hide the price label when a reorder line has no price — render the whole value content, label included, only when there is a price, leaving an empty value element so columns stay aligned; add the spec case — reorder files in scope
- [x] B3: Line up the stock count total row on a phone — the finished count's total row must not render an empty value element that takes a gap, so its first value starts where the other rows' values start — stock-count files in scope
- [x] B4: Keep each event's date and guest count beside its name — replace `.pu-event-name { flex: 0 1 18rem }` so the event rows share one name column sized to the longest name, capped at 18rem, with the date and guest count right after it; dated and undated rows line up at 390 and 1440 — production-units files in scope

## Technical Considerations
- New files needed: none.
- Model, backend, auth, security, data: none.

## Out of Scope
- The sideways scroll of `/diagnosis/:id` on a phone (older than these plans).

## Critical Questions
- none

## Execution Notes
- `scope-check.mjs --drift` → `REALITY: clean`, Step 0 not run.
- Plan's `ng test` command (4 specs) → exit 0, `TOTAL: 153 SUCCESS`; `platform-dashboard.page.spec.ts` → `TOTAL: 32 SUCCESS`; `node --test scripts/test/style-711.test.mjs` → pass 3, fail 0.
- `pnpm run build` → exit 0 (budget warnings only). `pnpm run lint` and `test:ci` are left to the gate.
- B3: before the change, a temporary spec (removed again) drew the finished count at 390px: every row name and first value box ended at 367px and the empty total-row element computed to `display: none`. The offset the walk saw did not reproduce there; the empty element is now not rendered on a phone, which changes nothing in that measurement. The Human card checks it.
- B1: the cap is written `max-inline-size: min(32rem, 100%)`, as the sibling `.ai-shot` rule does (the kit check refuses a new fixed page width).
- B2: only the label and price depend on there being a price; the supplier picker stays.
