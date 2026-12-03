# Plan 824 — Link buttons lose their underline, request cards pack without gaps, and list names stay on one line on a phone

Status: draft
Depends-on: 821
Snapshot: f40d9107

## Problem Statement

The Planner's screenshot check of `orch/style-w2` (plans 817 + 821 + 823, QA account seeded) on 2026-12-03, before
handing cards (rule approved by Dandan 2026-12-03, "do all 5"), found three misses:

1. **Link buttons are underlined.** Every `<a>` styled as a button shows the browser underline: request card
   «התקשרות» / «וואטסאפ» (`request-card.component.html:17,22` — `a.c-btn-ghost c-btn-ghost--sm`), «עריכה לפני אישור»,
   dashboard «לכל הבקשות» (`frontdesk_week_all_requests`) and «להתחלת ההקמה». Plan 817 fixed only `a.c-chip`
   (`src/styles.scss` tail). Fix once in the engine: `a[class*='c-btn']` (and any `.c-btn*` on an `<a>`) gets
   `text-decoration: none`, also on hover/focus.
2. **Request cards leave empty blocks** (`/requests`, 1366 px): the grid rows take the tallest card's height, so a
   short card leaves a hole under it. Dandan asked for cards packed densely (2026-12-03, round 3). Use the same
   approach as the supplier order cards (plan 820, `supplier-orders.component.scss` `.so-grid`: CSS columns from tablet
   width, `break-inside: avoid`), with the column count following the width (`column-width` from a token so 1–3
   columns fit), keeping each card's own height.
3. **List names wrap to two lines on a phone** (`/inventory` 375 px: «שיני שום קלופות», «פלפל שחור גרוס»), against
   `app-list-container` ("every row stays on one line"). The name cell of a list row is one line with an ellipsis, and
   the full name shows in the shared tooltip when it is cut. Fix it in the shared list row cell
   (`app-list-shell` / `app-column-carousel-cell`), not per page.

## Goals & Success Criteria

Goal: buttons look like buttons, request cards pack with no holes, and list rows stay one line.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass.
- [ui] `e2e/ui/824-1.spec.ts` (seeded QA account, `pnpm run seed:qa` data): `/requests` → every `a.c-btn-ghost` has
  computed `text-decoration-line: none`; at 1366 px no request card's top is more than 24 px below the bottom of the
  card above it in its column; `/inventory` at 375 px → every product-name cell is one line (height ≤ one line-height
  + padding) and a cut name has `text-overflow: ellipsis`.
- [human] Requests, dashboard and inventory on a phone and on a desktop · no underlined buttons, request cards packed with no empty blocks, product names on one line with "…".
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

## Execution Mode
- Parallel: no — runs in run `style-w2` after 821.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/requests/**
src/app/shared/list-shell/**
src/app/shared/column-carousel/**
src/app/pages/inventory/components/inventory-product-list/**
_shared/debt-baseline.json
e2e/ui/824-1.spec.ts
scripts/test/style-*.test.mjs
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
- INV-7: preserves — request cards only change their layout; no booking or table path changes.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The underline fix extends the `.c-btn` engine rule
  (family `button`, rung 1); the card packing repeats plan 820's CSS-columns pattern; the one-line name uses the shared
  tooltip (family `tooltip`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: the list row name cell stays one line with an ellipsis
- house-tooltip — applies — how: a cut name shows its full text in [appTooltip]
- hints-in-tooltips — applies — how: no text added to the page
- house-keyboard-focus — applies — how: link buttons keep the shared focus ring, only the underline goes
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- empty-state-on-list — exception — why: empty states unchanged
- loading-and-error-states — exception — why: no load path changes
- loader-centered — exception — why: the loader is unchanged
- one-breakpoint-set — exception — why: uses the existing tablet breakpoint only
- anchored-popup — exception — why: no floating box changes
- row-action-icons — exception — why: row icons unchanged
- dropdown-opens-down — exception — why: no dropdown changes
- modal-centered — exception — why: no popup changes
- modal-scrollable — exception — why: no popup changes
- house-column-carousel — exception — why: the column carousel keeps its columns; only the name cell's wrapping changes
- tooltip-tap-dismiss — exception — why: the tooltip directive is unchanged
- house-scroll — exception — why: no scroller added
- unit-dropdown-add — exception — why: no unit dropdown changes
- live-summary — exception — why: no summary changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a user, I want buttons that look like buttons, packed cards and tidy one-line rows.

## Functional Requirements

### Must Have (P0)
- [ ] Engine: no underline on any `<a>` carrying a `.c-btn*` class (append to `src/styles.scss`).
- [ ] Requests grid packs with no holes, each card its own height, columns follow the width.
- [ ] List row name cell: one line, ellipsis, full name in the shared tooltip when cut.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Hebrew RTL; logical properties; tokens only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Take the browser underline off every link that looks like a button — src/styles.scss (append)
- [ ] A2: Pack the request cards with no empty blocks — 824-1 — src/app/pages/requests/**, e2e/ui/824-1.spec.ts
- [ ] A3: Keep list names on one line with "…" and the full name in the tooltip — src/app/shared/list-shell/**, src/app/shared/column-carousel/**, src/app/pages/inventory/components/inventory-product-list/**

## Technical Considerations
- Run the UI spec against a slot seeded with `pnpm run seed:qa` (plan 823); no read mocks needed.
- New files needed: `e2e/ui/824-1.spec.ts`.

## Out of Scope
- Other pages' card grids (only requests was seen with holes).

## Critical Questions
- none

## Execution Notes
- origin: Planner screenshot check of style-w2 before the 821 cards (2026-12-03; rule from Dandan's "do all 5").
- review (Architect + PM, Planner 2026-12-03): engine fix once, reuse 820's packing, shared row cell. open: none.
