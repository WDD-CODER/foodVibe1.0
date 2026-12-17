# Plan 905 — Recipe builder: open a sub-recipe from its row and come back to the recipe

Status: active
Track: feature
Depends-on: none
Snapshot: 6d0e3d87

## Problem Statement

Card reply of 2026-12-15 on the recipe builder: "when there is a sub-recipe as one of the ingredients, the edit button
should send the user to the sub-recipe's recipe-builder page without asking to save (it's in the process), and when
done with the sub-recipe it should send them back to the recipe they came from. If the user tries moving from the
sub-recipe to a different page, it asks to save the changes in which or both recipes have been changed (if any change
was done; if no change in both recipes it shouldn't ask). The idea: if the user wants to see what's in the
sub-recipe, they can go there - changed or not - and get back to the recipe they were working on."

Today the pencil chip on a preparation row (`recipe-ingredients-table.component.html` ~108-115) calls
`onQuickEditBadgeClick`, which returns at once for a recipe row (`getProductForGroup` only knows products): the
pencil does nothing. The product case already works this way (default leave-and-return): `onEditProduct`
(`recipe-builder.page.ts` ~690-733) keeps the work through `ReturnToService` (`core/services/return-to.service.ts`,
`returnUrl`, `keepDraft`/`takeDraft`, `consumeSkipLeaveQuestion`) and restores it on return. The leave guard is
`core/guards/pending-changes.guard.ts` (three-way `openTernary`).

## Goals & Success Criteria

Goal: a chef opens a sub-recipe from its row, looks or edits, and comes back to the recipe with all work kept; leaving elsewhere asks only about the recipes that really changed.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/**/*.spec.ts --include=src/app/core/services/return-to.service.spec.ts --include=src/app/core/guards/pending-changes.guard.spec.ts` passes.
- [ui] `e2e/ui/905-1.spec.ts`: on `/recipe-builder/<a dish with a preparation>`, change the dish name, press the pencil on the preparation row → the URL is that preparation's builder with no question; press back → the dish builder shows the changed name.
- [human] Recipe builder · change a dish, open its sub-recipe with the pencil, change nothing, go back · no question on the way, and the dish change is still there.
- [human] Recipe builder · change the dish and the sub-recipe, then open the products page from the menu · one question names both recipes and offers to save both, leave, or stay; with no changes in either, no question.
- [human] the stock count · from a no-match line press add new product · the product form opens with the name filled in, no confirm popup; save or back returns to the count with its numbers kept
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [auto] `pnpm run build` and `pnpm run lint` pass.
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
src/app/pages/recipe-builder/**
src/app/core/services/return-to.service.ts
src/app/core/services/return-to.service.spec.ts
src/app/core/guards/pending-changes.guard.ts
src/app/core/guards/pending-changes.guard.spec.ts
src/app/core/utils/unsaved-changes.ts
e2e/ui/905-1.spec.ts
src/app/core/services/breadcrumbs.md
src/app/core/guards/breadcrumbs.md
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

- sub-recipe leave-and-return — family: entity-form — rung: 2 — why: extends the builder's existing product leave-and-return (ReturnToService drafts) to a recipe row; no new service

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — applies — how: leaving to any other page asks once about every recipe in the chain that changed; none changed, no question
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — applies — how: the parent recipe's work is kept without asking and restored on return, as for a product
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — applies — how: on return, focus goes back to the row the chef left from
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef building a dish, I want to open a preparation it uses, check or fix it, and come straight back to my dish.

## Functional Requirements

### Must Have (P0)
- [x] The pencil on a preparation row opens `/recipe-builder/<sub id>` with `returnUrl` to the parent, keeping the parent's unsaved work as a draft (as `onEditProduct` does), and no leave question.
- [x] In the sub-recipe, saving or pressing back returns to the parent with its kept work restored; the returned-to row is focused.
- [x] Leaving the chain to any other page asks once: it names the recipes that changed (parent, sub, or both) and offers save all and leave / leave without saving / stay. With no changes, it does not ask.
- [x] A sub-recipe of a sub-recipe works the same way (the chain is the nested `returnUrl`s; drafts are keyed per recipe id).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — recipe builder frame unchanged.
- New dictionary keys for the question that names both recipes.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] D1: Make the pencil on a preparation row open that preparation's builder and keep the dish's work — row action, builder page, return-to draft — src/app/pages/recipe-builder/**
- [x] D2: Bring the chef back to the dish with its work restored after the sub-recipe — back and save paths — src/app/pages/recipe-builder/**, src/app/core/services/return-to.service.ts
- [x] D3: Ask once, naming every changed recipe, when the chef leaves the chain for another page — guard and question — src/app/core/guards/pending-changes.guard.ts, src/app/core/utils/unsaved-changes.ts
- [x] D4: Prove the round trip and the one question with a screen test — 905-1 — e2e/ui/905-1.spec.ts

## Technical Considerations
- The builder instance is reused across `recipe-builder/:id` (comments ~489, ~570) and listens to NavigationStart (~606-615): reset per-recipe state carefully.
- The duplicate-name link in `recipe-header.component.html` ~61 also moves between builders; let it use the same path.

## Out of Scope
- Editing a sub-recipe inside the dish page (no inline sub-editor).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- recipe builder extra a.
- Loop 2026-12-17 (merges into orch/cardfix-w3 pre-approved by Dandan; main waits for his ok).
- Step 0: REALITY drift - none of the listed commits touch this scope in a conflicting way - all ok.
- D1: table `editRecipe` output; page `onEditSubRecipe` keeps the work as `onEditProduct` does plus a `:chain` link {name, changed, row} and `leaveFor`s `/recipe-builder/<id>` (no question).
- Found while building: the router reuses this page across `recipe-builder/:id`, and `ngOnInit` ran only once, so a second recipe id showed the first recipe. Fixed: `route.data` (skip 1) reloads (`loadNextRecipe_`). The header type chip read a cached value (yield helper) - it now follows the page `recipeType` input (`typeDisplay_`).
- D2: browser back / the new "חזרה אל <name>" button / save return through `returnUrl`; the kept work is restored and the row pencil gets the focus. Kept-work key ignores `?saved=`.
- D3: `pendingChangesGuard` passes `nextState.url` to an optional `confirmLeaveTo`; `ReturnToService.peekDraft`. Back up the chain = usual question about this recipe only; elsewhere = one question naming changed recipes (save all / leave / stay), none when nothing changed; the chain drafts are dropped on leave.
- behaviour: the "חזרה אל" button was added (the plan says only "back"; the browser arrow is hard to find on a phone).
- behaviour: "save all" saves a kept parent from its kept copy (`saveRecipe` with auto labels); the parent page own gates (type change, portions confirm) do not run for it.
- Evidence: recipe-builder/**, return-to, guard specs 203/203; UI 905-1 green 3/3 on 4203/3003; real-app probe: one question "יש שינויים שלא נשמרו ב: פיצה X, רוטב לפיצה Y", stay keeps the page, no question with no change; direct vs chained preparation header identical; build ok; lint 0 errors; log-query no entries; REUSE ok; breadcrumbs clean.
