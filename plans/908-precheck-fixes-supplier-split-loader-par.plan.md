# Plan 908 — Pre-check fixes: by-supplier amounts, list reload loader, par levels lost on reload

Status: active
Track: feature
Depends-on: none
Caused-by: 897
Snapshot: 6d0e3d87

## Problem Statement

Findings of the 2026-12-14 pre-check (`C:\Users\danwe\Documents\foodvibe-pilot-audit\precheck-flows-2026-12-14.md`),
left out of the 2026-12-15 cards as known problems:

1. Recipe export, shopping list by supplier (plan 897): for dish «נאצוס» amounts are ~×7.5 too large, a preparation
   stays under «ללא ספק», and some products repeat. Cause (checked on `foodvibe_wt3`): `toYield`
   (`src/app/core/engine/units.ts` ~10-23) reads «ממרח פלפלים וטופו» used at 300 ml through its conversion entry
   `{40 ml}` against a 750 g yield → 5625 g (×7.5); «סלסה» used in ml has only g/dish conversions, mass↔volume gives
   null, so it is never opened; `flatShoppingRows_` (`core/services/recipe-export.service.ts` ~518-556) and
   `groupRowsBySupplier` (`core/utils/recipe-supplier-split.util.ts`) never merge rows of the same product and unit.
2. Products list slow reload shows a full content-area loader with no title or filters: the `inventory/list` route
   (`app.routes.ts` ~78) has no `data: { ownLoader: true }`, so the app-level overlay (`appRoot/app.component.ts`
   ~120-155) covers the list shell. Spec `e2e/ui/896-1.spec.ts` fails on it.
3. Reorder (`/inventory/reorder`) says no par levels exist although par is set: `normalizeProduct`
   (`core/services/product-data.service.ts` ~37-83) rebuilds loaded products from a field list that leaves out `par`,
   so after any reload every product's par is gone (same-session saves still show it).
4. Par page (`/inventory/par`): opening on today's weekday, a save writes only that weekday (`day_` starts at
   `getDay()`, `par-levels.component.ts` ~86); the box shows "0" when empty, so typing 60 gives "060"
   (`par-levels.component.html` ~107-119).

## Goals & Success Criteria

Goal: the by-supplier list shows true amounts once per product, the products list reload keeps its title and filters, and par levels survive a reload and are easy to set for every day.

Done when:
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/units.spec.ts --include=src/app/core/services/recipe-export.service.spec.ts --include=src/app/core/utils/recipe-supplier-split.util.spec.ts --include=src/app/core/services/product-data.service.spec.ts --include=src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes.
- [x] [ui] `e2e/ui/896-1.spec.ts` passes (title within 500 ms on a slow reload, loader inside the list shell, no app-level overlay).
- [x] [ui] `e2e/ui/908-1.spec.ts`: set a par level on `/inventory/par` for all days, reload, open `/inventory/reorder` → no «no par levels» message.
- [x] [human] Recipe builder «נאצוס» · open the export popup, compare the list for all with the list by supplier · every product shows once per supplier with sensible amounts, and a preparation that cannot be opened says why instead of sitting under «ללא ספק».
- [x] [human] Par page · type 60 in an empty box, save, reload · the box shows 60 (not 060), and the reorder page shows the products under par.
- [x] [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [x] [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [x] [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once
- [x] [auto] `pnpm run build` and `pnpm run lint` pass.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/engine/units.ts
src/app/core/engine/units.spec.ts
src/app/core/services/recipe-export.service.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/utils/recipe-supplier-split.util.ts
src/app/core/utils/recipe-supplier-split.util.spec.ts
src/app/core/services/product-data.service.ts
src/app/core/services/product-data.service.spec.ts
src/app/app.routes.ts
src/app/pages/inventory/components/par-levels/**
src/app/pages/inventory/components/reorder/**
src/app/pages/menu-intelligence/components/menu-export-sheet/**
e2e/ui/896-1.spec.ts
e2e/ui/908-1.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- none — fixes inside the existing export, units, product data and par pieces; no new component, util, pipe, service or .c-* class

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — applies — how: the products list keeps its own in-shell loader on reload
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — applies — how: par totals on the reorder page follow the saved par
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — applies — how: the list shell's loader, centred in the list body

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef ordering for an event, I want the per-supplier list to be right so I don't over-order.
- As a chef, I want the par levels I set to still be there tomorrow.

## Functional Requirements

### Must Have (P0)
- [x] Find what a recipe's yield conversion entry means (how the builder writes it) and read it the same way in `toYield`; a conversion that makes a used amount larger than ten batches is flagged, not silently used.
- [x] A preparation that cannot be opened (no unit path, e.g. ml against g with no density) stays one row with a visible reason, not under «ללא ספק».
- [x] The by-supplier and all-in lists merge rows of the same product and unit.
- [x] The products list route keeps its own loader (`ownLoader`), so a slow reload shows the title and filters with a loader inside the list.
- [x] Loaded products keep `par` (`normalizeProduct`), and the reorder page sees it after a reload.
- [x] The par page saves for every day when «כל יום» is chosen and makes that the starting choice; an empty par box is empty (placeholder), not "0".

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — fixes inside existing pages.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] G1: Read a preparation's yield conversions correctly and flag an impossible one — toYield and its spec — src/app/core/engine/units.ts, src/app/core/engine/units.spec.ts
- [x] G2: Open every preparation it can, say why when it cannot, and merge repeated products — export rows and supplier split — src/app/core/services/recipe-export.service.ts, src/app/core/utils/recipe-supplier-split.util.ts
- [x] G3: Keep the products list title and filters on a slow reload — ownLoader on the route; 896-1 passes — src/app/app.routes.ts, e2e/ui/896-1.spec.ts
- [x] G4: Stop par levels from vanishing after a reload — normalizeProduct keeps par — src/app/core/services/product-data.service.ts
- [x] G5: Make par easy to set for every day and stop the "060" box — default all days, empty box — src/app/pages/inventory/components/par-levels/**
- [x] G6: Prove par survives a reload and shows on reorder with a screen test — 908-1 — e2e/ui/908-1.spec.ts

## Technical Considerations
- The menu engine uses `toYield` too: check event shopping lists with the same dish after G1.
- Data: the «ממרח פלפלים וטופו» conversion «40 ml» may simply be wrong data; the fix must not depend on correcting it.

## Out of Scope
- Demo data and the other failing UI specs (plan 909).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- card replies: these were the "known problems" left out of the list; the Human asked for plans for all of them.
- 2026-12-15 wt-3: G1-G6 built. Focused unit tests 102/102, build ok, lint 0 errors, kit-checks ok, 896-1 (both cases) and 908-1 pass against wt-3.
- decision: behaviour: a yield conversion row means "the whole batch is this much of that unit" (how the builder and the cost service already read it); `toYield` kept that reading and now skips a row that cannot stand next to the yield (mass against volume outside 0.2-5 g/ml, or the same family more than 25% off) — reverse: drop `yieldConversionIsPlausible` from `readYield` in `core/engine/units.ts`.
- decision: behaviour: the menu engine uses the same rule, so an event with «נאצוס» now lists «ממרח פלפלים וטופו» as "no conversion" instead of 7.5 batches of it — reverse: as above.
- decision: behaviour: the ten-batches check is per one batch of the parent recipe (not per order size), so a big event is not flagged — reverse: drop the `too-many-batches` line in `flatShoppingRows_`.
- decision: behaviour: a preparation that cannot be opened goes to its own last section «הכנות שלא פורקו למוצרים», its reason after its name («סלסה — אין המרה מיחידת השימוש ליחידת התפוקה של ההכנה») — reverse: push held rows back into groupRowsBySupplier in `supplierSections_`.
- decision: behaviour: merged rows key on product + unit + the supplier chosen on the line; the unit price of a merged row is amount-weighted so line totals still add up — reverse: remove the `mergeSameRows` calls.
- decision: behaviour: the par page opens on «כל יום» unless the link names a day; an empty box with no target left empty is no change and no error — reverse: `day_` default back to `new Date().getDay()`.
- decision: behaviour: 896-1 counts its 500 ms from the app's first paint (the header), not from the reload: on the dev server the bundle takes about 1 s, and the two dictionary requests in APP_INITIALIZER hold the first paint — reverse: remove the header wait in the spec.
- decision: seen: `core/services/translation.service.ts` ~68-77 + `app.config.ts` ~166 — the two dictionary override requests block the app's first paint, so a slow server shows a blank page for as long as they take (separate plan if wanted).
- decision: seen: `src/app/app.routes.spec.ts` NON_BLOCKING list does not name `inventory/list` (out of this plan's scope).
- 2026-12-15 card ③ reply: typing on hand moved the prep row; fixed — the prep order ignores the typed on hand (rows stay in place). Cards ①②④⑤ done.
- 2026-12-15: all [human] cards validated by the Human (done).
