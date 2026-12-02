# Plan 805 — A product's price is the average of its suppliers unless a supplier is chosen, and planning can choose

Status: draft
Depends-on: 809
Snapshot: c8218190

## Problem Statement

Today one rule prices every product: `chooseSupplier()` (`src/app/core/engine/supplier-choice.ts:14-33`) takes the
line's chosen supplier when it has a price, otherwise **the cheapest** priced supplier, otherwise the general price;
`getEffectivePrice()` (`src/app/core/utils/product-source.util.ts:8-9`) wraps it for recipe cost
(`recipe-cost.service.ts:352`), the recipe row (`recipe-ingredients-table.component.ts:713`), the quick edit, the
product list and form, and the event plan (`event-plan.engine.ts:84-95`, with per-event `supplierMoves`).

Dandan, 2026-12-02: the cheapest price is misleading. Wanted:
- **Everywhere no supplier is selected, the price is the average** of the product's priced suppliers, and the screen
  says it is an average.
- Selecting one supplier gives that supplier's price; selecting several gives the average of the selected ones, again
  labelled as an average. This holds in the recipe builder, the inline quick edit and the quick-edit popup.
- **When planning (menu pricing, events)** the user must be able to choose, per product, the average or a specific
  supplier's price — otherwise the planned cost can be far from what the order will cost.
- **Orders keep ordering from the cheapest supplier for now** (`supplier-orders.util.ts`); a better ordering rule is
  its own later plan (806).

## Goals & Success Criteria

Goal: one price rule — chosen supplier(s) → their price (average when several); none → average of all priced
suppliers; none priced → general price — labelled on screen, with a per-product choice in event planning.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci` and `pnpm run test:server` pass, with spec cases for the
  rule: two suppliers 10 and 20, no choice → 15 and `basis: 'average'`; chosen 20 → 20 and `basis: 'supplier'`;
  chosen supplier unpriced → 15 `average`; no priced supplier → general price `basis: 'general'`; an event product
  set to a supplier → that price in the plan; set to average → 15; supplier orders still pick the cheapest supplier.
- [ui] `e2e/ui/805-1.spec.ts`: recipe builder with a product priced 10 and 20 at two suppliers and no supplier on the
  row → the row's price shows 15 with the label «ממוצע»; choose the 20 supplier on the row → 20, no label.
- [human] Recipe builder, quick edit (popup and inline): a product with several suppliers shows the average labelled
  «ממוצע» until you pick a supplier; with two picked it shows their average, labelled.
- [human] Menu/event pricing: for one product switch between «ממוצע» and a specific supplier · the planned cost
  changes to match; the supplier order list still orders from the cheapest supplier.

## Execution Mode
- Parallel: no — runs after 804 (same quick-edit panel).
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/engine/supplier-choice.ts
src/app/core/engine/supplier-choice.spec.ts
src/app/core/engine/event-plan.engine.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/engine/event-plan.service.ts
src/app/core/utils/product-source.util.ts
src/app/core/utils/product-source.util.spec.ts
src/app/core/utils/product-price.util.ts
src/app/core/services/recipe-cost.service.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/models/menu-event.model.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
src/app/shared/quick-edit-product-panel/**
src/app/pages/menu-intelligence/components/supplier-orders/**
src/app/pages/menu-intelligence/components/pricing-meter/**
shared/schemas/entities/menu-event.schema.ts
server/generated/schemas/**
server/test/supplier-choice-schema.test.js
public/assets/data/dictionary.json
e2e/ui/805-1.spec.ts
src/app/core/engine/testing/event-plan.fixture.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/engine/portions-plan.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/core/utils/shopping-list-table.util.spec.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/decisions/**
src/app/core/engine/portions.spec.ts
src/app/core/engine/units.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the price rule stays one shared function used by every caller; the event's choice is stored on the
  event document through the existing event save path.
- INV-2: preserves — no tenancy change; prices come from the same scoped products.
- INV-3: preserves — no cross-document write; the event stores its own per-product choice.
- INV-4: preserves — the new event field is added to the one Zod schema in `shared/schemas/entities/menu-event.schema.ts`, regenerated for the server, and validated on every write like the rest of the event.

## Reuse Check

- `.cost-average` (recipe-ingredients-table, a local muted note beside the cost, same idea as the «ממוצע» note of plan 807) — family `badges`, rung 3: a one-line local style, no shared class fits.
- no new component, util, pipe, service or `.c-*` class. The rule stays in `chooseSupplier()` (family
  `helpers`, rung 1: extend the one price rule rather than add a second); the event's per-product choice extends the
  existing `supplierMoves` on the event (same schema entry) — family `helpers`, rung 1; the picker in pricing is the
  existing supplier picker (`src/app/shared/supplier-picker/`) — family `pickers`, rung 1.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- dropdown-opens-down — exception — why: the per-product choice reuses the existing supplier picker as it opens today
- hints-in-tooltips — exception — why: the «ממוצע» mark is a visible label on the price, not an explanation
- house-tooltip — exception — why: no hint is added
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- anchored-popup — exception — why: no small floating box is added
- row-action-icons — exception — why: no row action changes
- confirm-destructive-action — exception — why: nothing is deleted
- unsaved-changes-on-leave — applies — how: the event's price choice is part of the event form's unsaved state
- house-keyboard-focus — exception — why: no new focus handling

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want a product's price to be the average of its suppliers until I pick one, and to see that it is an average.
- As a manager pricing a menu, I want to choose per product whether to plan on the average or a specific supplier, so the plan matches what I will pay.

## Functional Requirements

### Must Have (P0)
- [ ] `chooseSupplier(product, chosen?)` accepts one id or a list of ids and returns `{ supplierId, pricePerBaseUnit,
  basis: 'supplier' | 'average' | 'general' | 'none' }`: chosen priced suppliers → their price (average of them when
  several); none chosen or none of the chosen priced → simple average of all positively priced named suppliers; none
  priced → general price; else none.
- [ ] Ordering is unchanged: `cheapestSupplier()` keeps the cheapest rule and supplier orders use it.
- [ ] Recipe cost, the recipe row, the product list/form price, the quick edit and the event plan use the new rule.
- [ ] Wherever a price shows with `basis: 'average'`, the label «ממוצע» shows beside it (recipe row, quick edit
  popup and inline, pricing meter).
- [ ] Quick edit: already shows the averages (plan 807: marked chips; plan 809: none marked → average of all, locked);
  only switch its local averaging onto `chooseSupplier()` so there is one rule. Reuse the `price_average` key.
- [ ] Recipe builder (Dandan 2026-12-02): a row whose product has no supplier chosen in the recipe costs the average,
  not the cheapest, in the row and the recipe total.
- [ ] Event planning: per product, a choice «ממוצע» (default) or a specific supplier, stored on the event (extend
  `supplierMoves` / the event schema; old events without it read as «ממוצע»); the planned cost follows it.
- [ ] An ADR in `docs/brain/decisions/` records the price rule change (cheapest → average for costing; cheapest kept for orders).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- «ממוצע» is a small muted label next to the price. New dictionary keys: `price_average` «ממוצע» and any label the
  pricing choice needs (Hebrew, short).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Change the one price rule to average the suppliers unless some are chosen, and keep cheapest for orders — chooseSupplier basis and list of ids; getEffectivePrice; specs; ADR — src/app/core/engine/supplier-choice.ts, src/app/core/utils/product-source.util.ts, docs/brain/decisions/**
- [x] A2: Show the average label wherever a price is an average — recipe row, recipe cost, quick edit popup and inline; 805-1 — src/app/pages/recipe-builder/components/recipe-ingredients-table/**, src/app/core/services/recipe-cost.service.ts, src/app/shared/quick-edit-product-panel/**, e2e/ui/805-1.spec.ts
- [x] A3: Let event planning choose average or a specific supplier per product — event schema field, engine, pricing UI; server schema test — src/app/core/engine/event-plan.engine.ts, src/app/core/models/menu-event.model.ts, shared/schemas/entities/menu-event.schema.ts, src/app/pages/menu-intelligence/components/pricing-meter/**, src/app/pages/menu-intelligence/components/supplier-orders/**

## Technical Considerations
- Regenerate `server/generated/schemas/**` with the project's schema build after editing `shared/schemas`.
- Keep `chooseSupplier`'s old single-id call shape working for existing callers.
- New files needed: `e2e/ui/805-1.spec.ts`, one ADR file.
- Security surface: none (no auth/storage change).

## Out of Scope
- How orders pick suppliers (plan 806).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 ("extra" idea, then: average everywhere no supplier is selected; planning must choose
  average or a specific supplier per product; orders keep cheapest for now).
- review (Architect + PM, Planner 2026-12-02): one rule stays one function; ordering split out so plan and order can
  differ only by the user's choice; event choice reuses supplierMoves. open: none.
- builder (round 0): A1, A2 done; A3 built (engine, per-product picker in supplier orders, specs) but not green. `pnpm run test:ci`: 11 FAILED, all golden numbers of `src/app/core/engine/testing/event-plan.fixture.ts` (tomato A 6 / B 5, no supplier on the lines → now costed at the average 5.5, was the cheapest 5): plan-snapshot, shopping-list-table, supplier-orders.util, event-plan.service, export.service, menu-intelligence.service specs (out of scope). Needs `approved: src/app/core/engine/testing/event-plan.fixture.ts` (pin the tomato ingredient lines to supplierB so the golden numbers hold). build + lint pass.
- decision: the event's per-product price choice is a `supplierMoves` entry with `fromSupplierId: 'average'` (`PRICE_CHOICE_FROM`); no schema change.
- builder (resume): fixture pinned to supplierB (approved 805-1); event-plan.engine.spec crate case pinned to supplierB; test:ci all green.
- seen: src/app/shared/supplier-picker/supplier-picker.component.ts:101 — the tooltip names `chooseSupplier().supplierId`, empty when the price is an average.
- builder (round 1, ask 805-1 approved): pinned the fixture's tomato ingredient lines (and the crate spec's replaced pasta line) to supplierB; build, lint, test:ci (3479 pass), test:server (2316 pass), override/icons/native-select/ledger/breadcrumbs/ci-scope/manifest checks all exit 0.
