# Plan 1068 — The assistant creates and changes recipes and dishes, converts them, and warns when events use them

Status: draft
Depends-on: 1067
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 8 of Step 4. Actions B1 to B4, pages P11 to P14 and P16. The general create and change exist, but no skill uses them:

1. A recipe has many ingredients, each of which must be found. One lookup per ingredient uses up the 6 rounds of a turn.
2. A change replaces the whole list of ingredients, so a model that repeats it with a mistake loses a line.
3. Nobody warns that a dish is on the menu of Thursday's event.

## Goals & Success Criteria
**Primary:** "תוסיף מתכון לרוטב עגבניות: 2 קילו עגבניות, בצל אחד, כפית מלח" gives one card with every ingredient linked to its product, in at most three lookups.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-write-tools operator-resolvers recipe-convert operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `תוסיף מתכון לרוטב עגבניות: 2 קילו עגבניות, בצל אחד, כפית מלח, יוצא ליטר וחצי`: one card with three lines and the yield.
- [human] Paste `תוריד את המלח ותוסיף 20 גרם סוכר`: the card shows one removed and one new line, the rest folded.
- [human] Ask to delete a dish of a coming event: the card names the event.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
server/operator/**
server/services/operator-*.js
server/test/operator-*.test.js
scripts/operator-sim/**
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/**
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/user.service.spec.ts
public/assets/data/dictionary.json
docs/operator/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every read and every write runs as the member through the route the page uses, which decides again.
- INV-2: preserves — business and member come from the signed token; an id of another business is `not_found`.
- INV-3: preserves — one route call per confirmed step; the route keeps stock, totals and links consistent as today.
- INV-4: preserves — what the model may send is a strict Zod shape built from the shared schemas; the route checks the body again.
- INV-6: preserves — the model is called only by the server.

## Reuse Check

- resolveMany — family: operator-assistant — rung: 3 — why: `resolve_item` for up to 30 names in one call, with the same matching — uses: none (server code)
- changeLines — family: operator-assistant — rung: 3 — why: applies "add, change, remove" to the stored list in code, so that the model never repeats it — uses: none (server code)
- usedIn — family: operator-assistant — rung: 3 — why: in which coming events, menus and recipes an item is used, over the existing reads — uses: none (server code)
- B3 — family: operator-assistant — rung: 3 — why: a row of the actions table over the convert route — uses: none (server code)

## Adopt Check

- none — why: no new dependency; the app's own routes and the existing tools do the work.

## Defaults

- ai-knows-now — exception — why: the prompt keeps its date lines; days are counted from them as today.
- empty-state-on-list — exception — why: no list page is added or changed.
- loading-and-error-states — exception — why: no screen loads data; the panel keeps its working steps, messages and retry (plan 1059).
- hints-in-tooltips — exception — why: no hint is added.
- unit-dropdown-add — exception — why: a unit list on a card offers only units the item can be converted from (plan 1059).
- leave-and-return — exception — why: no new page state.
- app-list-container — exception — why: no list page.
- one-breakpoint-set — exception — why: no breakpoint is added.
- house-tooltip — exception — why: no tooltip is added.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary panel.
- tooltip-tap-dismiss — exception — why: the tooltip directive is not changed.
- show-source-file — exception — why: nothing is imported from a file.
- unsaved-changes-on-leave — exception — why: the card is not a form of a page; it stays in the service when the member moves to another page.
- dropdown-opens-down — exception — why: no new dropdown; the card keeps the lists of plan 1059.
- disabled-explains-why — exception — why: no new button that can be blocked; the card keeps the rule of plan 1059.
- house-keyboard-focus — exception — why: no new control; the card keeps the keys of plan 1059.
- loader-centered — exception — why: no loader is added.
- house-scroll — exception — why: no scrolling block is added.
- confirm-destructive-action — exception — why: every write already waits for the card; nothing is deleted for good.
- deleted-product-keeps-recipe-row — exception — why: no delete of a product is added or changed; a deleted product keeps its row in a recipe as today.
- anchored-popup — exception — why: no floating box is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `resolve_item` and `resolveIn` (`resolvers.js`), `nameSnapshot`, `recipeSchema`, `PUT /data/:type/:id/convert`, `propose_create`, `propose_update`, `propose_trash`, the limit of 6 rounds (`OPERATOR_TOOL_ROUNDS`), lines of a card (plan 1063).

## User Stories
- As a chef, I want to dictate a recipe while I cook, so that it is written down before I forget the amounts.
- As a sous-chef, I want to change one ingredient by saying it, so that the other fourteen stay as they are.

## Functional Requirements

### Must Have (P0)
**Creating.**
- [ ] Name, ingredients with amount and unit, yield, and steps when said. The rest is left empty and the answer says what is missing for a cost, in one sentence.
- [ ] All ingredients are looked up in one call. Found for sure: linked. Unsure: one question that lists all unsure ones together. Not found: the line stays as a text without a product, marked `לא מקושר למוצר`, and the assistant offers to add the product.
- [ ] An amount without a unit ("בצל אחד") is a piece. "כפית", "כוס" and "קורט" go to the kitchen measures the recipe page has.
- [ ] A preparation or a dish: taken from the words ("מנה", "הכנה", "רוטב"), otherwise asked with two buttons.
**Changing.**
- [ ] The model says only what to add, change or remove. The server applies it to the list as it is stored now.
- [ ] Yield, steps, portions, labels, favourite and approval can be changed. A selling price only by owner and consultant.
- [ ] A dish that is in a coming event: the card says in how many, with the nearest one. It is not blocked.
- [ ] **Converting and the Trash.** B3 turns a preparation into a dish and back, and is undone by the opposite. Moving to the Trash names where the item is used. Restore as for other items.
- [ ] A cost in an answer is the one the app calculated, or "no cost yet"; the model adds nothing up.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Lines are those of plan 1063. New keys: `op_line_unlinked`, `op_used_in_events` (`בתפריט של {n} אירועים, הקרוב: {name}`), `op_used_in_recipes`, `op_convert_to_dish`, `op_convert_to_prep`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Look up all ingredients of a recipe in one call — `resolve_item` takes `names` (up to 30) and answers each as found, unsure or unknown, in the order given. Tests: 15 names; two near names; a name twice; a deleted product; one call counts as one round — server/operator/resolvers.js, server/operator/skill-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-resolvers.test.js
- [ ] A2: Change a list by what the member said, without repeating it — `propose_update` takes `lines: { add, change, remove }` for a field described by plan 1063, and refuses a whole new list for recipes and dishes. Tests: remove by name; change of one amount; a line that is not there; the recipe changed meanwhile; the other lines stay byte for byte — server/services/operator-write-tools.js, shared/schemas/ai-operator.schema.ts, server/operator/registry.js, server/test/operator-write-tools.test.js
- [ ] A3: Say where a recipe or dish is used before it is changed or deleted — `usedIn` on the card's note. Tests: a past event does not count; a saved menu; a preparation inside a dish; an event the member may not see is not named — server/services/operator-lookups.js, server/operator/proposal-view.js, server/test/operator-lookups.test.js, server/test/operator-proposal-view.test.js
- [ ] A4: Convert a preparation into a dish and back, with undo — row B3. Tests: the refusals of the route in plain words; undo; an item in the Trash — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A5: Show an unlinked ingredient and the note about events on the card — Tests: linked, unlinked, used in two events — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `recipes`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: a recipe of three ingredients; one of twelve; an unknown ingredient; "קורט מלח"; no yield; "תוריד את המלח"; "תכפיל את המתכון" is refused with a word about the cook page; convert; delete a dish of an event; a correction after the save; a staff member and the selling price. Then the skill `recipes`: body of 40 lines at most, tools named once, all names go into one lookup, and a change names only what changes. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/recipes.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — the pages P11 to P14 and P16 and the rows B1 to B4; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1006 (create and change), 1060, 1063.
- The limit of 6 rounds stays. A recipe takes: lookup, card, answer. The cases check that a recipe of 12 ingredients stays within 4.
- Backend / API: none new.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Reading a recipe from a photo or a link: the import page.
- Inventing a recipe: the page has its own AI helper, and the assistant links to it.
- Doubling amounts: the cook page does it.

## Critical Questions
- none

## Execution Notes
