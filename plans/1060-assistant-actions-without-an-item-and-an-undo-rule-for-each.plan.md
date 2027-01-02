# Plan 1060 — Each action of the assistant brings its own words, its own undo rule, and may start without an item

Status: draft
Depends-on: 1059
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
The base for the other 15 flows of Step 4 (`docs/operator/program-2.md`). Today:

1. An action of its own route needs an existing item. A stock count, a table booking and a waitlist entry have none.
2. One long text describes every action to the model, whichever job it does. With 20 more actions it would become too long to follow.
3. Only a waste entry and a plain create, change or delete can be undone. Each new action would add one more special case to the undo code.

## Goals & Success Criteria
**Primary:** a new action is one row in one table: who may, which fields, its words for the model, its card, its route and how it is undone.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-registry operator-special-tools operator-skill-turn operator-turn operator-send-route` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `זרקתי 2 ק״ג עגבניות, התקלקל`, confirm, then paste `תבטל`: both cards look and work as before this plan.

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

- undoRuleOf — family: operator-assistant — rung: 3 — why: one answer to "how is this step taken back" for every kind, in place of the checks for waste spread over the undo code — uses: none (server code)
- actionWords — family: operator-assistant — rung: 3 — why: builds the description of `propose_action` from the rows of the loaded skills — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `proposeActionArgsSchema`, `SPECIAL_ACTIONS`, `SEND_ACTIONS`, `RECORD_ACTIONS`, `verifyRecord`, `ID_SHAPE`, `mapAnswer`, `BY_CODE`, `AT_CONFIRM` (`special-actions.js`), `ACTION_TOOLS`, `proposeAction`, `LINK_PAGES` (`operator-action-tools.js`), `inverseOf`, `isWasteStep`, `checkTarget` (`operator-undo.js`), `UNDOABLE` (`action-log.js`), `D1.void`.

## User Stories
- As a cook, I want to undo what the assistant just saved, whatever it was, so that I am not afraid to use it.
- As a member, I want to be told before I confirm when something cannot be undone, so that I look twice.

## Functional Requirements

### Must Have (P0)
**Without an item.**
- [ ] A row may say `target: 'none'`. Then `targetId` must be missing; for every other row it stays required and is checked as today (`bad_args`).
- [ ] The card, the log and the confirm of such an action work without an id. After the save the log holds the id the route answered, so that "this" and undo find it.
- [ ] The label of such a card comes from the row (for a count, its date), never from the model.
**Words per action.**
- [ ] Each row holds its own `words`: one or two short English sentences with its fields. `propose_action` describes only the actions of the skills loaded in this turn, and for a turn without a skill the short names only.
- [ ] An action outside the loaded skills still works when the model names it: the check of who may stays where it is.
**Undo.**
- [ ] Each row says how it is undone: another action with its fields, or `none`. Nothing is undone by writing to the database directly.
- [ ] A row with `none` shows one line on its card before the confirm: `אי אפשר לבטל את זה מהצ׳אט`. The sends keep their own line.
- [ ] An undo is refused with `changed_since` when the item changed after the step, as today.
- [ ] Waste keeps its undo with the same words and the same result, now through the rule.
**Many rows.**
- [ ] The table moves into one file per area (sends, stock, events) behind the same exports, because one file with 30 actions cannot be read. No behaviour changes by the move.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- New key: `op_no_undo` (`אי אפשר לבטל את זה מהצ׳אט`), as the card's existing note line.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Split the table of actions into one file per area, with nothing else changed — `server/operator/actions/` holds sends, stock and events; `special-actions.js` stays the one door with the same exports. The tests pass without a changed line — server/operator/special-actions.js, server/operator/actions/**, server/breadcrumbs.md
- [ ] A2: Let an action start without an existing item — `target: 'none'`, the optional `targetId`, the id check of the confirm, the log row with the id from the answer. Tests: a missing id on a row that needs one; an id on a row that takes none; the log row after a save; an answer without an id — shared/schemas/ai-operator.schema.ts, server/operator/special-actions.js, server/operator/action-log.js, server/operator/proposal-view.js, server/services/operator-action-tools.js, server/services/operator-confirm.js, server/test/operator-special-tools.test.js, server/test/operator-write-route.test.js, server/test/operator-action-log.test.js
- [ ] A3: Tell the model only about the actions of the job it is doing — `words` in each row, `actionWords(skills)` builds the description for each turn. Tests: the waste skill sees D1 and D1.void only; two skills see both; no skill sees short names; the length stays under 1,500 characters for any two skills — server/operator/special-actions.js, server/services/operator-action-tools.js, server/services/operator-turn.js, server/test/operator-skill-turn.test.js, server/test/operator-turn.test.js
- [ ] A4: Give every action its own undo rule — `undo({ step, item })` in the row answers `{ action, targetId, fields }` or `null`; `undoRuleOf` replaces `isWasteStep` and the fixed list in the log's query; the undo card and its confirm run that action's own `prepare` and `request`. Tests: waste undone as before; a stage move and a send are refused with the same reasons as today; an item changed in between; an undone step is not undone twice — server/operator/special-actions.js, server/operator/action-log.js, server/services/operator-undo.js, server/test/operator-undo-route.test.js, server/test/operator-action-log.test.js
- [ ] A5: Say on the card when something cannot be undone — the note of a row without a rule. Tests: a card with the line and one without — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, public/assets/data/dictionary.json, server/test/operator-proposal-view.test.js
- [ ] A6: Write down how a new action is added, step by step — the actions document gets "a new action is one row" with every part of a row; registry rows, folder map, manifest — docs/operator/**, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1017, 1027 (actions), 1012, 1055, 1058 (undo and recent actions), 1059 (fields that can be changed).
- New files needed: `server/operator/actions/*.js`.
- Model changes: none. Backend / API: `targetId` may be missing in a card and in the log. Data / migration: old log rows keep their id.
- Auth and validation: unchanged; the confirm runs `policy.decideAction`, the row's `allowed` and the route, in this order.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- New actions: they come with their flows, plans 1061 to 1077.
- Lines with amounts on a card: plan 1063.

## Critical Questions
- none

## Execution Notes
