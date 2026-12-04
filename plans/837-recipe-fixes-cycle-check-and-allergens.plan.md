# Plan 837 — Recipe fixes: no loops in the recipe builder, and the allergens in one line

Status: draft
Depends-on: none
Snapshot: 35ccfbad

## Problem Statement
A chef can put a preparation inside another preparation (a sub-recipe), up to five levels deep. Nothing stops the chef from adding a sub-recipe that already uses the recipe being edited: preparation A holds B, then B is edited and A is added to it. The cost and the weight maths quietly stop at depth five and show a wrong total, and the event planner later reports "הכנה מעגלית". The recipe builder is the one place that can prevent it, and today it does not. A second small gap: the recipe builder does not show which allergens the whole recipe carries (the sub-recipes included); only the recipe book list does, so a chef cannot check a recipe while writing it. This plan blocks the loop in the builder with a clear message, and shows the rolled-up allergens under the ingredients.

## Goals & Success Criteria
**Primary:** in the recipe builder, adding a sub-recipe that would lead back to the recipe being edited is refused with a message that names the loop, and the builder shows the allergens of the whole recipe as chips.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/utils/recipe-cycle.util.spec.ts` (itself, a direct loop, a loop through two levels, a loop deeper than five levels, a sub-recipe that is not a loop, a new recipe with no id, a missing sub-recipe), `src/app/core/utils/recipe-allergens.util.spec.ts` (products only, a sub-recipe's allergens, a loop does not hang, nothing linked), `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts` (a looping pick is refused and the row is not changed; a fine pick is accepted) and `src/app/pages/recipe-builder/recipe-builder.page.spec.ts` (save refused when the form holds a loop; the allergen chips follow the ingredients).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — a direct loop is refused: open a saved preparation from `/recipe-book`, click the ingredient search on a new row and pick that same preparation; the row stays empty and a red message says the recipe cannot be added because it creates a loop.
- [human] Card — a loop through another recipe is refused: make preparation B contain preparation A and save. Open A, add B as an ingredient; the red message names the loop, for example "A ← B ← A", and no line is added. Pick a different preparation that does not use A; it is added normally.
- [human] Card — the allergens line: in a recipe whose ingredients include a product with an allergen (for example milk), the line under the ingredients table shows the chip "חלב"; remove that ingredient and the chip disappears; add a sub-recipe that holds such a product and the chip returns.

## Execution Mode
- Parallel: yes — the recipe builder is also touched by plans 821 (style) and 758 (house style pass); 827 (data quality screen) reads recipes but shares no builder file.
- Concurrent plans: 821 (scope names `src/app/pages/recipe-builder/components/recipe-ingredients-table/**`), 758.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/recipe-cycle.util.ts
src/app/core/utils/recipe-cycle.util.spec.ts
src/app/core/utils/recipe-allergens.util.ts
src/app/core/utils/recipe-allergens.util.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.ts
src/app/pages/recipe-builder/recipe-builder.page.html
src/app/pages/recipe-builder/recipe-builder.page.scss
src/app/pages/recipe-builder/recipe-builder.page.spec.ts
public/assets/data/dictionary.json
src/app/core/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — no entity or schema changes; the check runs on the client before save and reads the recipes already loaded.
- INV-3: preserves — nothing is written across documents; the cycle check only refuses a save, and the allergen line only reads.
- INV-1: preserves — the recipe builder is an existing screen with its existing roles; no money or per-person data is added.

## Reuse Check

- `recipe-cycle.util.ts` (`findRecipeCycle`) — family: none — rung: 4 — why: no existing function walks the sub-recipe tree to find a way back to a given recipe; `recipe-cost.service.ts` only stops at depth five and the event engine's cycle detection works on an event plan, not on a recipe being edited.
- `.rb-allergens` and `.rb-allergens-label` (recipe-builder.page.scss) — family: none — rung: 4 — why: a one-off flex row for the label and the existing allergen chips; no shared row class exists.
  (The allergen chips reuse the existing allergen chip class and the allergen resolver; no new component or class.)

## Adopt Check
- recipe-cycle.util.ts (findRecipeCycle) — verdict: skip — why: domain logic, a short walk over the recipe map; no package is added.

## Defaults

- empty-state-on-list — exception — why: no list is added; with no allergens the line shows nothing.
- loading-and-error-states — exception — why: nothing new is loaded; the refusal is a message on a user action.
- hints-in-tooltips — exception — why: the refusal is a result message, not a hint on a control.
- disabled-explains-why — exception — why: no control is disabled by this plan.
- house-tooltip — exception — why: no tooltip is added.
- unit-dropdown-add — exception — why: no dropdown option logic is changed; a refused pick leaves the search as it was.
- unsaved-changes-on-leave — exception — why: the builder already has the guard; this plan adds no form.
- live-summary — exception — why: the allergen line already follows the open form through the page's existing ingredient-change signal; the card for it is the allergens card above.
- app-list-container — exception — why: the allergen line is a row of chips, not a list; the ingredients table keeps its own shell.
- row-action-icons — exception — why: no row action is added or changed.
- one-breakpoint-set — exception — why: no media query is added.
- house-column-carousel — exception — why: no column is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `RecipeIngredientsTableComponent.onItemSelected`, `getExcludeNamesForRow`; `RecipeBuilderPage.saveRecipe`, `recipeId_`, `ingredientsFormVersion_`; `RecipeFormService.buildRecipeFromForm`; `resolveRecipeAllergens`; `KitchenStateService.recipesById_` and `productsById_`.

## User Stories
- As a chef, I want the builder to refuse a sub-recipe that would loop back to the recipe I am editing, so that my cost and weight figures are never silently wrong.
- As a chef, I want the refusal to say which recipes form the loop, so that I know what to fix.
- As a chef, I want to see all the allergens of the recipe, sub-recipes included, while I write it, so that I do not have to leave the page to check.

## Functional Requirements

### Must Have (P0)
- [ ] `findRecipeCycle(rootId, candidate, recipesById)` returns the chain of recipe names that leads from the candidate back to the recipe being edited (for example `['A', 'B', 'A']`), or `null` when there is no loop. It follows sub-recipe lines (`type: 'recipe'` with a `referenceId`) with a visited set, so it ends on any data and finds loops deeper than the five levels of the cost maths. A candidate whose id equals the root is a loop at once. A root without an id (a recipe not saved yet) has no loop.
- [ ] Picking a recipe in the ingredient search of the builder runs the check first. On a loop: the row is not changed, the search stays as it was, and a red message appears: «לא ניתן להוסיף את «{name}»: זה יוצר מעגל ({path})». The message uses the app's error toast (`UserMsgService.onSetErrorMsg`).
- [ ] Saving runs the same check over the form's sub-recipe lines as a last guard (a loop can arrive by paste, by AI fill or by another recipe edited in the meantime). On a loop the save is refused with the same kind of message and nothing is written.
- [ ] A product pick is never checked (products have no ingredients).

### Should Have (P1)
- [ ] A line under the ingredients table shows the recipe's rolled-up allergens as chips (`c-chip c-chip--tag c-chip--square c-chip--allergen`, text through `translatePipe`), read from the open form so it follows every edit, sub-recipes included to the same depth as the recipe book list. No allergens: the line is not shown.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — no page is added or reframed; the builder keeps its frame and gains one line of chips under the ingredients table.
- The allergen line sits right under `<app-recipe-ingredients-table>` inside the same section body: a small label «אלרגנים במתכון» then the chips, in the section's existing text style, RTL.
- The refusal is the existing error toast; no new modal.
- New keys in `public/assets/data/dictionary.json` (append only): `recipe_cycle_blocked` «לא ניתן להוסיף את «{name}»: זה יוצר מעגל ({path})»; `recipe_cycle_save_blocked` «לא ניתן לשמור: המתכון כולל את עצמו דרך «{name}» ({path})»; `recipe_rolled_up_allergens` «אלרגנים במתכון».

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add a check that finds a loop between recipes — new pure function `findRecipeCycle(rootId: string | null, candidate: Recipe, recipesById: Map<string, Recipe>): string[] | null` that walks the candidate's recipe lines with a visited set and returns the name chain back to the root, or null; a missing sub-recipe is skipped; no Angular, no `any`; add spec cases for itself, a direct loop, a loop through two levels, a loop deeper than five levels, a fine pick, a root with no id, a missing sub-recipe — src/app/core/utils/recipe-cycle.util.ts, src/app/core/utils/recipe-cycle.util.spec.ts
- [x] A2: Refuse a looping pick in the ingredients table — add `recipeId = input<string | null>(null)` to the table; at the top of `onItemSelected`, when `item.item_type_ === 'recipe'`, call `findRecipeCycle` with `KitchenStateService.recipesById_()` and the picked item as the candidate; on a loop call `userMsg_.onSetErrorMsg` with `recipe_cycle_blocked` (`{name}` = the picked recipe, `{path}` = the chain joined with « ← ») and return before `group.patchValue`, leaving `editingNameAtRow_` as it is; add spec cases: a looping pick leaves the row unchanged and shows the message, a fine pick patches the row, a product pick is never checked — src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
- [x] A3: Pass the edited recipe's id and guard the save — in the builder template bind `[recipeId]="recipeId_()"` on `<app-recipe-ingredients-table>`; in `saveRecipe`, right after the blocking-rows check and before any confirmation question, when `recipeId_()` is set, run `findRecipeCycle` for each form line of type recipe (read from `recipeForm_.getRawValue()`); on a loop show `recipe_cycle_save_blocked` through `onSetErrorMsg` and return without saving; add spec cases: a form with a looping line is not saved, a form without one is — src/app/pages/recipe-builder/recipe-builder.page.ts, src/app/pages/recipe-builder/recipe-builder.page.html, src/app/pages/recipe-builder/recipe-builder.page.spec.ts
- [x] A4: Let the allergen resolver work on a list of ingredient lines — in `recipe-allergens.util.ts` add `resolveIngredientAllergens(ingredients, recipesById, productsById, maxDepth?, depth?)` holding the existing loop and make `resolveRecipeAllergens` call it, behaviour unchanged for every current caller; add a spec file with cases: products only, a sub-recipe's allergens, a loop between two recipes ends, a depth limit, nothing linked gives an empty list — src/app/core/utils/recipe-allergens.util.ts, src/app/core/utils/recipe-allergens.util.spec.ts
- [x] A5: Show the rolled-up allergens in the builder — in the page add `protected rolledUpAllergens_ = computed(...)` that reads `ingredientsFormVersion_()`, maps the form's linked ingredient rows to `{ referenceId, type }` lines and calls `resolveIngredientAllergens` with `state_.recipesById_()` and `state_.productsById_()`; in the template, under the ingredients table, when the list is not empty show the label `recipe_rolled_up_allergens` and one chip per allergen (`@for ... track a`); add a few lines to the page `.scss` only if the label and chips need spacing (logical properties); add a spec case: adding a product with an allergen shows its chip and removing it hides it — src/app/pages/recipe-builder/recipe-builder.page.ts, src/app/pages/recipe-builder/recipe-builder.page.html, src/app/pages/recipe-builder/recipe-builder.page.scss, src/app/pages/recipe-builder/recipe-builder.page.spec.ts
- [x] A6: Add the Hebrew texts and the map entry — append the three keys named in UI/UX Notes to the dictionary; add the new util to the `utils/` table of the core breadcrumbs — public/assets/data/dictionary.json, src/app/core/breadcrumbs.md

## Technical Considerations
- Dependencies: `KitchenStateService` (`recipesById_`, `productsById_`), `UserMsgService`, `TranslationService` (placeholders are `{name}` and `{path}`, replaced as the other keys are), `resolveRecipeAllergens` and its callers in the recipe book list.
- New files needed: `src/app/core/utils/recipe-cycle.util.ts` and its spec; `src/app/core/utils/recipe-allergens.util.spec.ts`.
- Model changes: none.
- Backend / API: none. The server accepts a looping recipe as before; blocking it on the server is a follow-up.
- Auth and validation: none new; the builder already limits who edits recipes.
- Security surface: none — no new input, secret or endpoint.
- Data / migration: none. A loop that already exists in saved data is not repaired; it simply cannot be created further here, and opening such a recipe still works.
- Project checks: signals only and `inject()`; `input()` for the new table input; no `any`; single quotes, no semicolons; Hebrew through `translatePipe` and `dictionary.json`; logical CSS only; no icon added; the core breadcrumbs entry is in scope; log-query and build checks are in Done-when.

## Out of Scope
- A waste percent on each ingredient line (today waste is the product's yield factor). It changes the line schema, the cost maths and every screen that shows cost: follow-up plan.
- Rolled-up allergens on the prep sheets and on the client quote document: follow-up (the quote document belongs to plan 829; the prep sheets to the live prep sheets work).
- Blocking a loop on the server, in the AI recipe flow, or in the paste dialog's own preview; the save guard in A3 catches them in the builder.
- Repairing loops already in saved data, or a report listing them.
- Changing the depth limit of five in the cost maths.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-C.md C-08. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): the loop is refused at pick time and again at save, with a toast and not a modal; a loop that already exists in saved data is left alone.
- Chosen without asking (behaviour): the audit's three items are split — the loop block and the builder's allergen line here; the per-line waste override and the allergens on prep sheets and the client document are follow-ups.
- Evidence: pnpm run build -> 0; pnpm run lint -> 0 (0 errors); pnpm run test:ci -> 0, 4221 SUCCESS (one earlier spec failure fixed: translate stubbed in the table spec).
- [ui] cards (the three [human] cards) are human-checked; no [ui] tag items.
