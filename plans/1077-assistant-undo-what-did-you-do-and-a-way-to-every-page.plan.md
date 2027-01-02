# Plan 1077 — Undo works for every saved action, "what did you do" is exact, and no request ends without a way

Status: draft
Depends-on: 1076
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 16 of Step 4, the last one. Actions L1 and L2, page P74. After plans 1061 to 1076 three things are left:

1. Undo and the list of last actions were built for four kinds of actions and now serve about forty. Plan 1058 left known small faults in them.
2. Fourteen processes have no action of the assistant. Asked for one of them, it must lead to the right page and not only say no.
3. The skills were written one by one. Together they may take requests from each other.

## Goals & Success Criteria
**Primary:** every action of the list is either undone by "תבטל" or says before the confirm that it cannot be, and every one of the 74 processes ends in a card, an answer or a button to its page.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay operator-special-tools operator-recent-route operator-proposal-view operator-policy operator-skill-turn` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts --include=src/app/core/components/operator-widget/operator-widget.component.spec.ts --include=src/app/core/services/operator-chat.service.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `coverage-pending.json` holds no row: every action with mode `confirm` or `auto` has a skill and cases.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `מה עשית היום?`: each thing in one plain line, and what was undone is marked.
- [human] Change an event's client by the assistant, then paste `תבטל`: the card names both clients.
- [human] Paste `תעצב לי את רצפת המסעדה`: one sentence and a button to the floor plan.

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
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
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

- PAGE_LINKS — family: operator-assistant — rung: 2 — why: the two links of `show_link` become one table with every page that has no action — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `undo_last`, `listToday`, `undoRuleOf` (plan 1060), `showLink` and `LINK_PAGES`, `showLinkArgsSchema`, `coverage-pending.json`, `operator-coverage.mjs`, the recent actions of plan 1058, the skills of plans 1061 to 1076.

## User Stories
- As a member, I want to take back anything that can be taken back with one word, so that I dare to try.
- As a new worker, I want to be led to the right page, so that I learn where things are.

## Functional Requirements

### Must Have (P0)
**Undo.**
- [ ] Every action with mode `confirm` is tested in one table: do, undo, and the stored item equals the one before; or it has no rule and its card said so.
- [ ] "תבטל את הפחת" and "תבטל את מה שעשית לפני זה" find the step by kind or by order among the last actions. Unclear: buttons with the last ones.
- [ ] A card with several steps is undone as a whole, last step first. When one step cannot be, the card says which, and the member decides.
- [ ] The undo card after a change of a linked item (a client, a supplier, a venue) shows both names, not "unknown item".
- [ ] After one of two entries was undone, the folded line shows one cancelled and one valid, not both as cancelled.
- [ ] A correction of which only the cancelling was left after a refused new entry: the card says so before the confirm, and the assistant offers to make the new entry first.
- [ ] **What did you do.** Today, yesterday or on a day within 30 days: one line each, in the words of the card, with what was undone. Only the member's own actions.
**A way for everything else.**
- [ ] One link per page for the processes without an action: import of products, suppliers and clients; import of recipes; the cook page; the shopping trip; production units; calendar; the front desk's settings, knowledge and floor plan; export, design and import of a menu; dish analysis and sales; the diagnosis; merging clients; settings, team and access.
- [ ] The link is shown only to who may open the page, and only when its module is on. Otherwise one sentence on who can do it.
- [ ] X1, X2 and X3 stay refused: emptying the Trash, deleting for good, deleting many.
- [ ] **Together.** For each skill two sentences that sound like another one ("תוריד 2 קילו עגבניות": waste, stock or an order?) choose the right skill or ask.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- No new piece. Links use the existing button; the questions use the buttons of plan 1059.
- New keys: one per page link (`op_link_…`), `op_undo_partly` (`שלב אחד אי אפשר לבטל: {what}`), `op_correction_half`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Prove for every action that undo brings the old state back — one test that walks over the table of actions with the example data. An action without a rule must have its line on the card. What fails is fixed in its row — server/test/operator-undo-route.test.js, server/operator/actions/**, server/services/operator-undo.js
- [ ] A2: Undo by kind, by order and as a whole card — `undo_last` takes `what?` and `back?`; the steps of one card are undone together, last first. Tests: two kinds; the one before last; a step in the middle that cannot be undone; changed meanwhile — server/services/operator-undo.js, server/operator/action-log.js, shared/schemas/ai-operator.schema.ts, server/test/operator-undo-route.test.js, server/test/operator-action-log.test.js
- [ ] A3: Repair the three known faults of the undo card and the folded line — names of linked items in an undo card; the mark of each entry; the warning of a half correction. Each with a test that fails before — server/operator/proposal-view.js, server/services/operator-confirm.js, src/app/core/components/operator-widget/**, src/app/core/services/operator-chat.service.ts, src/app/core/services/operator-chat.service.spec.ts, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, server/test/operator-proposal-view.test.js, public/assets/data/dictionary.json
- [ ] A4: Tell what was done on a day in the words of the cards — `today` becomes `what_i_did` with a day. Tests: undone ones; 40 actions; another member's actions never — server/services/operator-undo.js, server/operator/action-log.js, server/test/operator-special-tools.test.js, server/test/operator-recent-route.test.js
- [ ] A5: Lead to the right page when there is no action — the table of links with page, role and module; the description lists names only. Tests: every page exists in the app's routes; staff; a module that is off; the 14 processes and the three links each once — server/services/operator-action-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-special-tools.test.js, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `undo`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: undo of each group of actions; "תבטל את הפחת"; undo of something that cannot be; nothing to undo; what did you do today and yesterday; each page link once; emptying the Trash; sentences between two skills. Then the skill `undo`: body of 40 lines at most, tools named once, a second skill `ways` holds the links, so that `undo` stays short. The prompt's choice of skills is changed only where a sentence between two skills fails. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/undo.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — the page P74 and the 14 pages that now have a link; every process page says card, answer or link; the coverage file is empty; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: all plans 1060 to 1076.
- Backend / API: none new. Data / migration: none; older log rows without the new fields are listed by kind and label.
- After this plan Step 4 is complete. What follows is the measuring of all flows, the Human's cards, and Step 5.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Making the assistant visible in the live app: Step 5.
- Undo after 30 days.
- Actions for the 14 processes.

## Critical Questions
- none

## Execution Notes
