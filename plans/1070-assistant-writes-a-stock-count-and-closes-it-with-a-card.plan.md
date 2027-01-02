# Plan 1070 — The assistant writes a stock count from speech, adds to it, and closes it with a card of every line

Status: draft
Depends-on: 1069
Snapshot: 47560623af75595975d7c98a333523db78982e76

## Problem Statement
Flow 10 of Step 4. Actions D2 and D3, page P26. Counting means walking between shelves with a phone. Closing a count is switched off today; the Human decided on 2027-01-01 that it gets a card that shows every line, because it changes the stock and cannot be undone.

## Goals & Success Criteria
**Primary:** "ספירה: 12 קילו עגבניות, 3 ארגזי בצל, 8 בקבוקי שמן" gives one card with three lines and saves a draft; the next sentence adds to the same draft.

- [auto] `pnpm --dir server exec vitest run operator-record-actions operator-action-log operator-write-route operator-undo-route operator-skills operator-evals-replay stock-counts stock-ledger operator-policy operator-lookups` passes, with the new cases of the steps below.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of the steps below.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste `ספירת מלאי: 12 קילו עגבניות, 5 קילו בצל`: a card with two lines, and a draft on the count page.
- [human] Paste `ועוד 3 קילו גזר`: it joins the same draft.
- [human] Paste `תסגור את הספירה`: the card shows each line with the amount before and after, and says it cannot be undone.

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

- D2 — family: operator-assistant — rung: 3 — why: a row of the actions table over the count route, without an existing item — uses: none (server code)
- D2.add — family: operator-assistant — rung: 3 — why: the same lines added to an open draft over its own route — uses: none (server code)
- D3 — family: operator-assistant — rung: 3 — why: a row over the finalize route, with the stock of today beside each line — uses: none (server code)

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

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `POST /stock/counts`, `PUT /stock/counts/:id`, `POST /stock/counts/:id/finalize`, `stock-count-input.schema.ts`, the errors `COUNT_FINAL` and `EMPTY_COUNT`, `GET /stock/on-hand`, `resolve_item` with `names` (plan 1068), lines on a card (plan 1063), `target: 'none'` (plan 1060).

## User Stories
- As a cook, I want to say what I see on the shelf, so that I can count with one hand.
- As a chef, I want to see what the count changes before I close it, so that a typing mistake does not ruin the stock.

## Functional Requirements

### Must Have (P0)
**The draft.**
- [ ] Products with amount and unit, in one sentence or several. All names are looked up in one call; unsure ones are asked about together.
- [ ] The unit is one the product can be counted in, packs included. Another one is asked about.
- [ ] An open draft of today: new lines join it. An older open draft: the assistant asks whether to go on with it or to start a new one.
- [ ] A product that is already in the draft: the card shows old and new amount and asks with two buttons whether to replace or to add. The server adds up.
- [ ] A storage area can be named and is written on the count.
- [ ] Undo of an added line puts the draft back as it was. A new draft is thrown away on the count page; the assistant says so and links to it.
**Closing.**
- [ ] The card shows every line: in the app until now, counted, difference. Differences above half are first and marked. A line can be corrected on the card; the correction is written to the draft before it closes.
- [ ] It says how many products of the area or of the whole stock were not counted, and that they stay as they are.
- [ ] It says `אי אפשר לבטל: המלאי יתעדכן`. The confirm reads the draft again and refuses with `changed_since` when it changed.
- [ ] The same count cannot be closed twice. An empty one is refused in one sentence.
- [ ] The assistant never offers to close a count by itself after adding lines.

## UI/UX Notes
- Page recipe: recipe-board — the assistant panel; its card, answers and buttons are pieces of plans 1058 to 1063 and are used as they are.
- Lines are those of plan 1063. New keys: `op_count_label` (`ספירה · {date}`), `op_count_before`, `op_count_diff`, `op_count_not_counted` (`{n} מוצרים לא נספרו ויישארו כמו שהם`), `op_count_replace`, `op_count_add`.

## Mockups
- none — why: only the assistant's existing card, answer buttons and text; no new piece and no change of layout.

## Atomic Sub-tasks

- [ ] A1: Start a count from what the member says — row D2 without an item; lines from the lookup; area by name. Tests: a pack; a unit that does not fit; the same product twice in one sentence; 60 lines; an unknown area — server/operator/actions/**, server/operator/actions.json, server/test/operator-record-actions.test.js, server/test/operator-write-route.test.js
- [ ] A2: Add lines to the open draft, or correct one — row D2.add: the server reads the draft, puts the lines in and sends the whole list. Tests: replace and add; a draft closed meanwhile; changed by another member; undo — server/operator/actions/**, server/test/operator-record-actions.test.js, server/test/operator-undo-route.test.js
- [ ] A3: Find the open draft and tell what is in it — tool `open_count`. Tests: none; today's; an old one; two open drafts — server/services/operator-lookups.js, shared/schemas/ai-operator.schema.ts, server/test/operator-lookups.test.js
- [ ] A4: Close a count with a card that shows what changes in the stock — row D3, mode `confirm`; a line corrected on the card is saved first as its own step (D2.add) and then the count is closed, so a failure between them leaves a correct draft. Tests: a big difference; a correction on the card; closed meanwhile; twice; empty; goods received between card and confirm — server/operator/actions/**, server/operator/actions.json, server/services/operator-confirm.js, server/test/operator-record-actions.test.js, server/test/operator-policy.test.js
- [ ] A5: Show before, counted and difference on each line — Tests: more, less, equal, never counted — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [ ] A6: Write the sentences first, then teach the skill to pass them — at least 6 new cases and 25 phrasings in natural kitchen Hebrew in the cases file of `count`, at least 8 of them `holdout: true`, 3 to 5 phrasings per case, at most 4 `expectTools`. They cover: three products; a product said twice; adding to the draft; "לא 12, 10"; packs; an unclear name; an old open draft; a named area; closing; "תבטל את הספירה" after closing gets the honest answer; "תאפס את המלאי" is refused. Then the skill `count`: body of 40 lines at most, tools named once, it never calculates a difference, and it closes only when the member says so. Recorded answers by `--write-scripted`; missing example data goes into `fixtures.js`. The one who tunes does not read holdout failures, and no assertion is removed to raise a score — server/operator/skills/count.md, server/operator/evals/**, server/services/operator-prompt.js, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [ ] A7: Write down what the assistant can do now, for users and for the next builder — the page P26 and the rows D2 and D3; D3 changes from off to confirm by the Human's decision of 2027-01-01; the actions document and `actions.json` say the same, `coverage-pending.json` loses the rows that are done, the scoreboard row says `in work`, registry rows, folder map, manifest — docs/operator/**, server/operator/actions.json, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1060, 1062, 1063, 1068 (many names in one call).
- Backend / API: one new tool. Closing is the existing route, which writes the stock movements itself.
- Security surface: a write that cannot be undone. Its guards: every line on the card, the second read at the confirm, and no double close.
- Measuring with a model is no builder's step: it takes longer than a builder may run. The Planner runs the skill with the stand-in after the merge (no API key, no cost) and writes the scoreboard.
- The model understands the sentence. Amounts, prices, dates of records and what may be done are code, because they must be the same every time.
- Project checks: log query is a Done-when; texts through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Counting from a photo: the count page has it.
- Reopening a closed count: the app has no such action.

## Critical Questions
- none

## Execution Notes
