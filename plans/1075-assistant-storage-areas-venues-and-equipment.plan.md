# Plan 1075 — The assistant adds and changes storage areas, venues and equipment

Status: draft
Depends-on: 1074
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 14 of Step 4. Actions D4 and E9, pages P27, P44 and P45. The general create and change can write them, but no skill does, and two things are checked only in the browser: a second venue with the same name, and a product that stands in two areas.

## Goals & Success Criteria
**Primary:** "תוסיף אולם, גן האירועים בשרון, רחוב הזית 4, עד 300 אורחים" gives one card with each detail in its own field.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-write-tools operator-registry operator-resolvers` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `תוסיף אולם, גן השקד, רחוב הזית 4 ראשון לציון, עד 300 אורחים`: one card with name, address and guests.
- [human] Paste `שים את העגבניות והבצל במקרר ירקות`: the card shows the two products that join the area.
- [human] Paste `יש לנו עכשיו 12 תנורים ניידים`: the card shows the old and the new number.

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

- sameNameOf — family: operator-assistant — rung: 3 — why: the check for an item with the same name that products and suppliers already have, used for venues, areas and equipment too — uses: none (server code)
- D4.products — family: operator-assistant — rung: 3 — why: a row of the actions table that adds or removes products of an area with `changeLines` of plan 1068 — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `stockAreaSchema` (`name`, `productIds`, `cadence`), `venue.schema.ts`, `equipment.schema.ts`, D4 and E9 in `actions.json`, `propose_create`, `propose_update`, `resolve_item` with `names`, `changeLines` (plan 1068).

## User Stories
- As a chef, I want to say where a product stands, so that the next count goes shelf by shelf.
- As an event manager, I want a new venue written down from the call, so that the next event finds it.

## Functional Requirements

### Must Have (P0)
- [ ] **Storage areas** (owner and consultant). Add with a name of up to 40 letters and how often it is counted; rename; put products in or take them out by name, all in one lookup.
- [ ] A product that is already in another area: the card says so and asks whether to move it. Moving is two steps of one card, so that both areas are right.
- [ ] **Venues** (owner and consultant). Name, address, contact, phone, number of guests, and notes on access. What has no field goes to the notes.
- [ ] A venue with the same or nearly the same name: the assistant shows it and asks whether it is the same place, before any card.
- [ ] **Equipment** (all). Name, kind, how many, and its state. "Two broke" lowers the number: the server subtracts and the card shows old and new.
- [ ] **All three.** Undo as for every create and change. Moving to the Trash only where the registry allows it; otherwise one sentence with the page.
- [ ] A change of a venue that coming events use says in how many; those events keep the copy they have.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New keys: `op_area_moves_from` (`עובר מ{name}`), `op_same_name` (`כבר יש {name}`), and the field names of the three types that the card does not have yet.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Check for the same name on the server, for venues, areas and equipment — `same_name` from `propose_create` with the found item. Tests: another case, a double space, a near name; an item in the Trash — server/services/operator-write-tools.js, server/operator/registry.js, server/test/operator-write-tools.test.js
- [ ] A2: Put products into an area and take them out, without repeating the list — row D4.products; a move is two steps. Tests: a product in two areas; 40 products; the area changed meanwhile; the second step fails; undo — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A3: Know every field of a venue and of equipment — field kinds, lists and Hebrew names in the registry; "two broke" as a difference the server applies. Tests: below zero; an unknown kind; an address in pieces — server/operator/registry.js, server/operator/resolvers.js, server/test/operator-registry.test.js, server/test/operator-resolvers.test.js
- [ ] A4: Show the fields of an area, a venue and equipment with their names — Tests: each type once; a moved product — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A5: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `places`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: a venue with all details; only a name; a venue that exists; a new phone of a venue; a new area with three products; a product that moves; "ספור אותו כל שבוע"; equipment that arrived; equipment that broke; "תמחק את כל הציוד" is refused; a staff member adds a venue. Then the skill `places`: body of 40 lines at most, tools named once, one skill for the three, with one example each. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/places.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A6: Write down what the assistant can do now, for users and for the next builder — the pages P27, P44 and P45 and the rows D4 and E9; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1060, 1068. Backend / API: none new.
- Data / migration: none; the check for a second name looks only at the moment of adding.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Joining two venues.
- The loading list of an event.
- The map position of a venue: set on the page.

## Critical Questions
- none

## Execution Notes
