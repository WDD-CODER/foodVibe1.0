# Plan 1049 — Supplier order fields, the diagnosis link and the production unit cards look like the rest

Status: draft
Track: design
Depends-on: 1047
Caused-by: 1047
Snapshot: acb7060a

## Problem Statement

The built pages of plan 1047 were opened at seven widths on 2026-12-31 (branch `orch/rows-shared` at `2ec00bb4`) and compared with the approved mockups. What differs:

- `/inventory/reorder`: the quantity field has the same muted fill as the value box around it, so it does not look like a field; and its unit stands far from it (or under it), because the wrapper `.reorder__qty` keeps the browser's default input width while the field inside is 5.5rem. The approved mockup `rows-with-fields` shows a white field with a border and the unit right beside it.
- `/dashboard`, "אבחונים": the diagnosis name is a bare link, so the browser paints it blue and underlined. The approved mockup shows it in the app's primary colour.
- `/production-units/:id`: every supplier card has its own width (the page was not in a mockup), so the cards make a ragged edge, while "לבדיקה" and the total use the whole line.

Main meanwhile shows the price rises card to every business (plan 1038, commit `2c637624`); the run branch still shows it only with the front desk module.

## Goals & Success Criteria

**Primary:** the three pages match the approved look, and the dashboard shows the price rises card as main does.

- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts --include=src/app/pages/production-units/production-units.page.spec.ts --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts` passes, with a new case: without the front desk module the price rises card is still shown.
- [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [human] `/inventory/reorder` on a phone, a tablet and a computer width · look at "להזמין" · a white field with a border, its unit right beside it; typing a quantity works as before.
- [human] `/dashboard`, "אבחונים" · look at a diagnosis name · it has the app's green, not blue, and it still opens the diagnosis.
- [human] `/production-units/:id` on a computer width · look at the supplier cards · all are equally wide, in one centred column with the title above them.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/styles.scss
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/production-units/production-units.page.html
src/app/pages/production-units/production-units.page.scss
src/app/pages/production-units/production-units.page.spec.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
e2e/ui/1047-2.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Writing outside the scope requires explicit consent: STOP, name the file and the change, offer `approved: <path>`.

## Architecture Impact

- INV-none: preserves — templates and style rules only; no data, service, route or server change.

## Reuse Check

- none — why: the rows piece, the fill modifier and the narrow page width are used as they are — uses: .c-rows__value, .c-rows__name, .c-rows-card--fill

## Adopt Check

- none — why: the project's own classes

## Defaults

- one-breakpoint-set — applies — how: `$break-desktop-min` from the shared breakpoint names
- empty-state-on-list — exception — why: no list or empty state changes
- loading-and-error-states — exception — why: no data request is added or changed
- unit-dropdown-add — exception — why: no unit dropdown is added or changed
- live-summary — exception — why: no summary value changes
- house-scroll — exception — why: no scrolling block is added
- unsaved-changes-on-leave — exception — why: no form behaviour changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a cook, I want to see at once where to type an order quantity so that I do not hunt for the field.

## Functional Requirements

### Must Have (P0)
- [ ] The differences above are gone from 360 to 1920 px, with no sideways scroll.
- [ ] Every action, link, test id, tour mark and disabled state stays.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — existing pages keep their layout; only widths, a field's look and a link colour change.
- The approved picture of the supplier orders page is `plans/mockups/1047/rows-with-fields.html` (read it in the main folder when the worktree lacks it).
- Hebrew RTL; logical properties only. No new translation key.

## Mockups
- none — brings two places back to the approved mockups of plan 1047 and gives the production unit page the same card width; the Human replied `no mockup needed` on 2026-12-31 to exactly these three changes.

## Atomic Sub-tasks

- [x] C1: Make the order quantity look like a field, with its unit beside it — append after the plan 1047 rows rules in `src/styles.scss`: `.c-rows__value .c-input:not(:focus)` gets `background: var(--bg-pure)` and `border-color: var(--border-default)`. In reorder's stylesheet give the wrapper `.reorder__qty` the width (`5.5rem`, or `calc(5.5rem + var(--space-12))` when it holds `.reorder__box--typed`, never wider than its box) and let the field fill it; from desktop width up the field, the unit and the pack text stay on one line and a long product name wraps instead — `src/styles.scss`, reorder files in scope
- [x] C2: Give a row name that is a link the app's colour — append in `src/styles.scss` `a.c-rows__name { color: var(--color-primary); text-decoration: none; }` with an underline on hover — `src/styles.scss`
- [x] C3: Make the production unit cards equally wide in one centred column — on `/production-units/:id` the title, event chips, tabs, cards, total and "לבדיקה" share one column of `--page-max-narrow`, centred; the supplier cards and the preparation cards get `c-rows-card--fill`. The list page `/production-units` keeps its width — production-units files in scope
- [x] C4: Show the price rises card to every business, as main does — remove the front desk condition around `app-price-rises-card` (keep `class="dash-wide"`) and the empty `@if (modules.has('frontdesk')) {}` block; the week card and the front desk checklist keep their condition; add the spec case — dashboard-overview files in scope
- [x] C5: Let the client page check accept the app's real phone margin — in `e2e/ui/1047-2.spec.ts` the two edge checks use 11 instead of 12: the shared gutter is 0.75rem, 11.25 px at the app's 15 px root size; then run `node scripts/inventory.mjs` and update the rows line in `docs/brain/component-families.md` — the e2e and docs files in scope

## Technical Considerations
- New files needed: none.
- Component styles sit in a cascade layer while `src/styles.scss` does not, so an engine rule wins over a layered component rule on the same element; reorder's field rules already stand outside the layer.
- Model, backend, auth, security, data: none.

## Out of Scope
- The supplier button of a product with no price and several suppliers: it stays, because the supplier is chosen there.
- The conflicts with main in the guide, the dictionary and the plan files: resolved when main is merged into the run branch.

## Critical Questions
- none

## Execution Notes
- The Human's words on 2026-12-31, after being shown the three differences: `no mockup needed`.
- Builder, 2026-12-31: `pnpm exec ng test` with the plan's three `--include` specs → exit 0, `TOTAL: 87 SUCCESS`; `pnpm run build` → exit 0. `pnpm run lint` is left to the gate.
- The unit column is `:host:has([header-title])` in the production units stylesheet (no wrapper element, no new class); the quantity line is `.c-cluster:has(> .reorder__qty)`.
- Already failing on `origin/orch/rows-shared`, not from this plan: the append-only case of `scripts/test/style-720.test.mjs` and three cases of `scripts/test/style-979.test.mjs`.
- `e2e/ui/1047-2.spec.ts` changed, not run (no running app in the builder folder).
